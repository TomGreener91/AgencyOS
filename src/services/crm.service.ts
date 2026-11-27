import { dataService } from '@/services/data.service';
import type { Engagement, ScoreSnapshot, ScoreSubject, Stakeholder } from '@/types';
import {
  planStageChange,
  planStakeholderSave,
  planTouchpointDelete,
  planTouchpointSave,
  type CrmWriteSet,
} from '@/utils/crmWrites';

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
  stageHistory: [],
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
    newId: () => ctx.newId('stg'),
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
 * Saves a person, stamping audit fields and role history; edits write only profile fields (or just `fields`).
 */
export const saveStakeholderRecord = async (
  next: Stakeholder,
  ctx: CrmContext,
  fields?: readonly (keyof Stakeholder)[],
): Promise<Stakeholder> => {
  const now = ctx.now().toISOString();
  const prev = ctx.stakeholders.get(next.id);
  if (!prev) {
    const created = planStakeholderSave(
      undefined,
      { ...next, createdAt: now, createdBy: ctx.currentStaffId },
      now,
    );
    await dataService.saveStakeholder(created);
    return created;
  }
  const planned = planStakeholderSave(prev, next, now);
  const roleHistoryChanged = planned.roleHistory !== next.roleHistory;
  await dataService.updateStakeholder(
    planned,
    fields && [...fields, 'updatedAt', ...(roleHistoryChanged ? (['roleHistory'] as const) : [])],
  );
  return planned;
};

/**
 * Moves a person to a journey stage outside a touchpoint, recording stage history.
 */
export const changeStage = async (
  stakeholderId: string,
  toStageId: string,
  ctx: CrmContext,
): Promise<CrmWriteSet> => {
  const stakeholder = ctx.stakeholders.get(stakeholderId);
  if (!stakeholder) throw new Error(`Stakeholder ${stakeholderId} not found`);
  const planned = planStageChange(stakeholder, toStageId, {
    changedBy: ctx.currentStaffId,
    now: ctx.now().toISOString(),
    newId: () => ctx.newId('stg'),
  });
  if (!planned) return EMPTY_SET;
  const set: CrmWriteSet = {
    ...EMPTY_SET,
    stakeholders: [planned.stakeholder],
    stageHistory: [planned.entry],
  };
  await dataService.commitCrmWriteSet(set);
  return set;
};

/**
 * Stores a new score snapshot for a person or organisation.
 */
export const rescore = (
  subject: ScoreSubject,
  subjectId: string,
  snapshot: ScoreSnapshot,
): Promise<void> => dataService.addScore(subject, subjectId, snapshot);
