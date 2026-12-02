// Proves a query reaches a table through an index: with sequential scans priced out, any Seq Scan
// left on the table means no index can serve the query.
import { sql, type SQL } from 'drizzle-orm';
import { expect } from 'vitest';
import type { Db } from '../../src/db/client';

type PlanNode = { 'Node Type'?: string; 'Relation Name'?: string; Plans?: PlanNode[] };

const nodesOf = (node: PlanNode): PlanNode[] => [node, ...(node.Plans ?? []).flatMap(nodesOf)];

/** Fails when the query's plan reads `table` with a Seq Scan, even with sequential scans turned off. */
export async function expectIndexScan(db: Db, query: SQL, table: string): Promise<void> {
  const plan = await db.transaction(async (tx) => {
    await tx.execute(sql`set local enable_seqscan = off`);
    const result: unknown = await tx.execute(sql`explain (format json) ${query}`);
    const [row] = (result as { rows: Array<Record<string, unknown>> }).rows;
    const raw = row?.['QUERY PLAN'];
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as Array<{ Plan: PlanNode }>;
  });
  const nodes = plan.flatMap((p) => nodesOf(p.Plan));
  expect(nodes.some((n) => n['Relation Name'] === table)).toBe(true);
  const seqScans = nodes.filter(
    (n) => n['Node Type'] === 'Seq Scan' && n['Relation Name'] === table,
  );
  expect(seqScans, `${table} is read by a Seq Scan`).toEqual([]);
}
