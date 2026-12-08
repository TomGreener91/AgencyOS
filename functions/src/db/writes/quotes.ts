// Writes quote versions and their approval. A quote's lines are one snapshot in `content`.
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Quote } from '@/types';
import * as t from '../schema';
import type { Tx } from './crm';

/** Projects whose workflow status an approval moves to Active. */
const PRE_ACTIVE = ['Lead', 'Quoting', 'With Client'] as const;

const snapshot = (quote: Quote) => ({
  sections: quote.sections,
  items: quote.items,
  percentageItems: quote.percentageItems,
  expenses: quote.expenses,
  config: quote.config,
});

/** Creates the quote's group if it is new, and saves the version, replacing one with the same id in the same group; false when the group belongs to another project or the version id to another group. */
export async function saveQuote(tx: Tx, quote: Quote): Promise<boolean> {
  const [storedVersion] = await tx
    .select({ groupId: t.quoteVersion.groupId })
    .from(t.quoteVersion)
    .where(eq(t.quoteVersion.id, quote.id));
  if (storedVersion && storedVersion.groupId !== quote.quoteGroupId) return false;
  await tx
    .insert(t.quoteGroup)
    .values({ id: quote.quoteGroupId, projectId: quote.projectId })
    .onConflictDoNothing();
  const [group] = await tx
    .select({ projectId: t.quoteGroup.projectId })
    .from(t.quoteGroup)
    .where(eq(t.quoteGroup.id, quote.quoteGroupId));
  if (group?.projectId !== quote.projectId) {
    return false;
  }
  const columns = {
    version: quote.version,
    status: quote.status,
    description: quote.description,
    dateCreated: quote.dateCreated,
    externalLevyPercent: quote.externalLevyPercent ?? null,
    content: snapshot(quote),
  };
  const saved = await tx
    .insert(t.quoteVersion)
    .values({ id: quote.id, groupId: quote.quoteGroupId, ...columns })
    .onConflictDoUpdate({
      target: t.quoteVersion.id,
      set: columns,
      setWhere: eq(t.quoteVersion.groupId, quote.quoteGroupId),
    })
    .returning({ id: t.quoteVersion.id });
  return saved.length > 0;
}

/** Saves an existing quote version's fields; false when it does not exist in that group and project. */
export async function updateQuote(tx: Tx, quote: Quote): Promise<boolean> {
  const [existing] = await tx
    .select({ id: t.quoteVersion.id })
    .from(t.quoteVersion)
    .innerJoin(t.quoteGroup, eq(t.quoteGroup.id, t.quoteVersion.groupId))
    .where(
      and(
        eq(t.quoteVersion.id, quote.id),
        eq(t.quoteVersion.groupId, quote.quoteGroupId),
        eq(t.quoteGroup.projectId, quote.projectId),
      ),
    );
  if (!existing) return false;
  await tx
    .update(t.quoteVersion)
    .set({
      version: quote.version,
      status: quote.status,
      description: quote.description,
      dateCreated: quote.dateCreated,
      // A save that leaves the levy out keeps the stored one, as the document update always did.
      ...(quote.externalLevyPercent === undefined
        ? {}
        : { externalLevyPercent: quote.externalLevyPercent }),
      content: snapshot(quote),
    })
    .where(eq(t.quoteVersion.id, quote.id));
  return true;
}

/** Marks a version Approved and moves a Lead, Quoting or With Client project to Active, stamping `decided_at`; false when the quote does not exist. */
export async function approveQuote(tx: Tx, id: string): Promise<boolean> {
  const approved = await tx
    .update(t.quoteVersion)
    .set({ status: 'Approved' })
    .where(eq(t.quoteVersion.id, id))
    .returning({ groupId: t.quoteVersion.groupId });
  const [row] = approved;
  if (!row) return false;
  const [group] = await tx
    .select({ projectId: t.quoteGroup.projectId })
    .from(t.quoteGroup)
    .where(eq(t.quoteGroup.id, row.groupId));
  if (group) {
    await tx
      .update(t.project)
      .set({ status: 'Active', decidedAt: sql`now()` })
      .where(and(eq(t.project.id, group.projectId), inArray(t.project.status, [...PRE_ACTIVE])));
  }
  return true;
}
