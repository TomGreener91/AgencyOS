import { describe, expect, it } from 'vitest';
import {
  CLIENTS,
  CONFIG_LISTS,
  ENGAGEMENTS,
  PROJECTS,
  SCORES,
  SETTINGS,
  STAFF,
  STAGE_HISTORY,
  STAKEHOLDERS,
} from '@/data/initialData';
import { ancestorsOf, buildOrgIndex, wouldCreateCycle } from '@/utils/orgTree';
import { validateScoringModel } from '@/utils/scoring';

const ids = (list: { id: string }[] = []): Set<string> => new Set(list.map((i) => i.id));

describe('seed data integrity', () => {
  const idx = buildOrgIndex(CLIENTS);

  it('resolves every organisation parent and has no cycles', () => {
    for (const c of CLIENTS) {
      if (c.parentId) expect(idx.byId.has(c.parentId), c.id).toBe(true);
      expect(wouldCreateCycle(c.id, c.parentId, idx), c.id).toBe(false);
    }
  });

  it('has an internal group at least four levels deep', () => {
    const depth = Math.max(...CLIENTS.map((c) => ancestorsOf(c.id, idx).length + 1));
    expect(depth).toBeGreaterThanOrEqual(4);
    expect(CLIENTS.some((c) => !c.parentId && c.relationship === 'internal')).toBe(true);
  });

  it('has duplicate department names under different parents', () => {
    const finance = CLIENTS.filter((c) => c.name === 'Finance');
    expect(new Set(finance.map((c) => c.parentId)).size).toBeGreaterThanOrEqual(2);
  });

  it('links people, touchpoints and projects to real records', () => {
    const units = ids(CLIENTS);
    const people = ids(STAKEHOLDERS);
    const projects = ids(PROJECTS);
    const staff = ids(STAFF);
    const touchpointTypes = ids(CONFIG_LISTS.touchpointTypes);
    for (const s of STAKEHOLDERS) {
      expect(units.has(s.clientId), s.id).toBe(true);
      if (s.ownerId) expect(staff.has(s.ownerId), s.id).toBe(true);
      s.connections.forEach((c) => expect(people.has(c.stakeholderId), s.id).toBe(true));
    }
    for (const e of ENGAGEMENTS) {
      expect(units.has(e.clientId), e.id).toBe(true);
      e.stakeholderIds?.forEach((id) => expect(people.has(id), e.id).toBe(true));
      e.projectIds?.forEach((id) => expect(projects.has(id), e.id).toBe(true));
      e.internalAttendeeIds.forEach((id) => expect(staff.has(id), e.id).toBe(true));
      expect(touchpointTypes.has(e.typeId ?? ''), e.id).toBe(true);
    }
    for (const p of PROJECTS) {
      expect(units.has(p.clientId), p.id).toBe(true);
      p.stakeholderIds?.forEach((id) => expect(people.has(id), p.id).toBe(true));
      if (p.leadStaffId) expect(staff.has(p.leadStaffId), p.id).toBe(true);
    }
  });

  it('only references existing config items', () => {
    const tagIds = ids(CONFIG_LISTS.tags);
    const journey = ids(CONFIG_LISTS.journeyStages);
    const unitTypes = ids(CONFIG_LISTS.organisationUnitTypes);
    [...CLIENTS, ...STAKEHOLDERS, ...PROJECTS].forEach((r) =>
      (r.tagIds ?? []).forEach((t) => expect(tagIds.has(t), r.id).toBe(true)),
    );
    STAKEHOLDERS.forEach(
      (s) => s.journeyStageId && expect(journey.has(s.journeyStageId), s.id).toBe(true),
    );
    CLIENTS.forEach((c) => c.unitTypeId && expect(unitTypes.has(c.unitTypeId), c.id).toBe(true));
  });

  it('keeps stage history consistent with current stages', () => {
    for (const s of STAKEHOLDERS.filter((p) => p.journeyStageId)) {
      const last = STAGE_HISTORY.filter((h) => h.stakeholderId === s.id)
        .sort((a, b) => a.changedAt.localeCompare(b.changedAt))
        .at(-1);
      expect(last?.toStageId, s.id).toBe(s.journeyStageId);
    }
  });

  it('ships a valid scoring model and consistent latest scores', () => {
    expect(SETTINGS.scoringModel).toBeDefined();
    expect(validateScoringModel(SETTINGS.scoringModel!)).toEqual([]);
    for (const s of STAKEHOLDERS.filter((p) => p.latestScore)) {
      expect(
        SCORES.some((x) => x.snapshot.id === s.latestScore?.id),
        s.id,
      ).toBe(true);
    }
  });

  it('includes the scenarios the CRM screens rely on', () => {
    expect(
      STAKEHOLDERS.filter((s) => s.isMainContact && !s.archived).length,
    ).toBeGreaterThanOrEqual(2);
    expect(STAKEHOLDERS.some((s) => !s.latestScore && !s.archived)).toBe(true);
    expect(STAKEHOLDERS.some((s) => s.archived)).toBe(true);
    expect(ENGAGEMENTS.some((e) => e.nextStep && !e.nextStep.completedAt)).toBe(true);
    expect(CLIENTS.some((c) => c.tagIds?.includes('tag_restricted'))).toBe(true);
    expect(PROJECTS.filter((p) => p.stakeholderIds?.length).length).toBeGreaterThanOrEqual(6);
    expect(PROJECTS.some((p) => p.status === 'Closed' && p.closureType === 'Lost')).toBe(true);
    expect(PROJECTS.some((p) => idx.byId.get(p.clientId)?.parentId)).toBe(true);
  });

  it('uses no names from the original real-person seed', () => {
    const text = JSON.stringify({ STAKEHOLDERS, ENGAGEMENTS });
    expect(text).not.toMatch(/Elon|Jeff B\.|Dr\. Gregory/);
  });
});
