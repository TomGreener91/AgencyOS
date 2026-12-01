import { dataService } from '@/services/data.service';
import type { ActionItem, Client, Engagement, Stakeholder } from '@/types';
import {
  planActionDelete,
  planActionSave,
  planTouchpointDelete,
  planTouchpointSave,
  type ActionDraft,
  type CrmWriteSet,
} from '@/utils/crmWrites';

/** Reads the activity records a write plan needs, from the session cache or by query. */
export type ActivityReader = {
  touchpoint(id: string): Promise<Engagement | undefined>;
  action(id: string): Promise<ActionItem | undefined>;
  actionsFor(touchpointIds: readonly string[]): Promise<ActionItem[]>;
};

export type CrmContext = {
  activity: ActivityReader;
  stakeholders: Map<string, Stakeholder>;
  currentStaffId: string;
  now: () => Date;
  newId: (prefix: string) => string;
};

/**
 * Saves a new or edited touchpoint with its actions (when given), reading its stored actions by query.
 */
export const saveTouchpoint = async (
  next: Engagement,
  ctx: CrmContext,
  actionDrafts?: ActionDraft[],
): Promise<CrmWriteSet> => {
  const [prev, existingActions] = await Promise.all([
    ctx.activity.touchpoint(next.id),
    ctx.activity.actionsFor([next.id]),
  ]);
  const set = planTouchpointSave({
    prev,
    next,
    existingActions,
    actionDrafts,
    changedBy: ctx.currentStaffId,
    now: ctx.now().toISOString(),
    newId: () => ctx.newId('act'),
  });
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Deletes a touchpoint and its stored actions.
 */
export const deleteTouchpoint = async (id: string, ctx: CrmContext): Promise<CrmWriteSet> => {
  const [prev, existingActions] = await Promise.all([
    ctx.activity.touchpoint(id),
    ctx.activity.actionsFor([id]),
  ]);
  if (!prev) throw new Error(`Touchpoint ${id} not found`);
  const set = planTouchpointDelete({ prev, existingActions });
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Creates or updates one action (including completing it), stamping who created it.
 */
export const saveAction = async (next: ActionItem, ctx: CrmContext): Promise<CrmWriteSet> => {
  const prev = await ctx.activity.action(next.id);
  const now = ctx.now().toISOString();
  const set = planActionSave({
    prev,
    next: prev ? next : { ...next, createdAt: now, createdBy: ctx.currentStaffId },
    now,
  });
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Deletes one action.
 */
export const deleteAction = async (id: string, ctx: CrmContext): Promise<CrmWriteSet> => {
  const prev = await ctx.activity.action(id);
  if (!prev) throw new Error(`Action ${id} not found`);
  const set = planActionDelete({ prev });
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Saves a person, stamping audit fields; edits write only profile fields (or just `fields`).
 */
export const saveStakeholderRecord = async (
  next: Stakeholder,
  ctx: CrmContext,
  fields?: readonly (keyof Stakeholder)[],
): Promise<Stakeholder> => {
  const now = ctx.now().toISOString();
  if (!ctx.stakeholders.has(next.id)) {
    const created = { ...next, createdAt: now, createdBy: ctx.currentStaffId, updatedAt: now };
    await dataService.saveStakeholder(created);
    return created;
  }
  const updated = { ...next, updatedAt: now };
  await dataService.updateStakeholder(updated, fields && [...fields, 'updatedAt']);
  return updated;
};

/**
 * Creates or updates an organisation unit.
 */
export const saveClientRecord = async (next: Client, prev: Client | undefined): Promise<void> => {
  if (prev) await dataService.updateClient(next);
  else await dataService.addClient(next);
};
