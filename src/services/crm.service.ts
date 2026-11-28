import { dataService } from '@/services/data.service';
import type { Client, Engagement, LevelHistoryEntry, Stakeholder } from '@/types';
import {
  planStakeholderSave,
  planTouchpointDelete,
  planTouchpointSave,
  type CrmWriteSet,
} from '@/utils/crmWrites';
import { planLevelHistory } from '@/utils/levels';

export type CrmContext = {
  engagements: Engagement[];
  stakeholders: Map<string, Stakeholder>;
  currentStaffId: string;
  now: () => Date;
  newId: (prefix: string) => string;
};

const EMPTY_SET: CrmWriteSet = {
  engagements: [],
  deleteEngagementIds: [],
  stakeholders: [],
  levelHistory: [],
};

const recordLevelHistory = async (entries: LevelHistoryEntry[]): Promise<LevelHistoryEntry[]> => {
  if (entries.length) await dataService.commitCrmWriteSet({ ...EMPTY_SET, levelHistory: entries });
  return entries;
};

/**
 * Saves a new or edited touchpoint together with every denormalised change it implies.
 */
export const saveTouchpoint = async (next: Engagement, ctx: CrmContext): Promise<CrmWriteSet> => {
  const set = planTouchpointSave({
    prev: ctx.engagements.find((e) => e.id === next.id),
    next,
    engagements: ctx.engagements,
    stakeholders: ctx.stakeholders,
    changedBy: ctx.currentStaffId,
    now: ctx.now().toISOString(),
    newId: () => ctx.newId('lvl'),
  });
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Deletes a touchpoint and recomputes the people it involved.
 */
export const deleteTouchpoint = async (id: string, ctx: CrmContext): Promise<CrmWriteSet> => {
  const prev = ctx.engagements.find((e) => e.id === id);
  if (!prev) throw new Error(`Touchpoint ${id} not found`);
  const set = planTouchpointDelete({
    prev,
    engagements: ctx.engagements,
    stakeholders: ctx.stakeholders,
  });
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
