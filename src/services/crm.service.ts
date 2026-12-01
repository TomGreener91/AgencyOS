import { dataService } from '@/services/data.service';
import type { ActionItem, Client, Engagement, LevelHistoryEntry, Stakeholder } from '@/types';
import {
  planActionDelete,
  planActionSave,
  planStakeholderSave,
  planTouchpointDelete,
  planTouchpointSave,
  type ActionDraft,
  type CrmWriteSet,
} from '@/utils/crmWrites';
import { planLevelHistory } from '@/utils/levels';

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

const EMPTY_SET: CrmWriteSet = {
  engagements: [],
  deleteEngagementIds: [],
  actions: [],
  deleteActionIds: [],
  levelHistory: [],
};

const recordLevelHistory = async (entries: LevelHistoryEntry[]): Promise<LevelHistoryEntry[]> => {
  if (entries.length) await dataService.commitCrmWriteSet({ ...EMPTY_SET, levelHistory: entries });
  return entries;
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
 * Saves a person, stamping audit fields, role history and level history; edits write only profile fields (or just `fields`).
 */
export const saveStakeholderRecord = async (
  next: Stakeholder,
  ctx: CrmContext,
  fields?: readonly (keyof Stakeholder)[],
): Promise<{ stakeholder: Stakeholder; history: LevelHistoryEntry[] }> => {
  const now = ctx.now().toISOString();
  const prev = ctx.stakeholders.get(next.id);
  const levelMeta = {
    subjectType: 'stakeholder' as const,
    subjectId: next.id,
    changedBy: ctx.currentStaffId,
    now,
    newId: () => ctx.newId('lvl'),
  };
  if (!prev) {
    const created = planStakeholderSave(
      undefined,
      { ...next, createdAt: now, createdBy: ctx.currentStaffId },
      now,
    );
    await dataService.saveStakeholder(created);
    const history = await recordLevelHistory(planLevelHistory(undefined, created, levelMeta));
    return { stakeholder: created, history };
  }
  const planned = planStakeholderSave(prev, next, now);
  const roleHistoryChanged = planned.roleHistory !== next.roleHistory;
  await dataService.updateStakeholder(
    planned,
    fields && [...fields, 'updatedAt', ...(roleHistoryChanged ? (['roleHistory'] as const) : [])],
  );
  const history = await recordLevelHistory(planLevelHistory(prev, planned, levelMeta));
  return { stakeholder: planned, history };
};

/**
 * Creates or updates an organisation unit and records any relationship or importance level change.
 */
export const saveClientRecord = async (
  next: Client,
  prev: Client | undefined,
  ctx: Pick<CrmContext, 'currentStaffId' | 'now' | 'newId'>,
): Promise<LevelHistoryEntry[]> => {
  if (prev) await dataService.updateClient(next);
  else await dataService.addClient(next);
  return recordLevelHistory(
    planLevelHistory(prev, next, {
      subjectType: 'organisation',
      subjectId: next.id,
      changedBy: ctx.currentStaffId,
      now: ctx.now().toISOString(),
      newId: () => ctx.newId('lvl'),
    }),
  );
};
