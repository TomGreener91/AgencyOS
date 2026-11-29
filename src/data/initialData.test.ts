import { describe, expect, it } from 'vitest';
import {
  CLIENTS,
  CONFIG_LISTS,
  CUSTOM_FIELDS,
  ACTIONS,
  ENGAGEMENTS,
  LEVEL_HISTORY,
  PROJECTS,
  STAFF,
  STAKEHOLDERS,
} from '@/data/initialData';
import { ancestorsOf, buildOrgIndex, wouldCreateCycle } from '@/utils/orgTree';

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
    const touchpoints = ids(ENGAGEMENTS);
    for (const a of ACTIONS) {
      expect(staff.has(a.ownerId), a.id).toBe(true);
      if (a.clientId) expect(units.has(a.clientId), a.id).toBe(true);
      if (a.touchpointId) expect(touchpoints.has(a.touchpointId), a.id).toBe(true);
      a.stakeholderIds.forEach((id) => expect(people.has(id), a.id).toBe(true));
    }
    expect(new Set(ACTIONS.map((a) => a.id)).size).toBe(ACTIONS.length);
    for (const p of PROJECTS) {
      expect(units.has(p.clientId), p.id).toBe(true);
      p.stakeholderIds?.forEach((id) => expect(people.has(id), p.id).toBe(true));
      if (p.leadStaffId) expect(staff.has(p.leadStaffId), p.id).toBe(true);
    }
  });

  it('only references existing config items', () => {
    const tagIds = ids(CONFIG_LISTS.tags);
    const leadTypes = ids(CONFIG_LISTS.leadTypes);
    [...CLIENTS, ...STAKEHOLDERS, ...PROJECTS].forEach((r) =>
      (r.tagIds ?? []).forEach((t) => expect(tagIds.has(t), r.id).toBe(true)),
    );
    PROJECTS.forEach((p) => p.leadTypeId && expect(leadTypes.has(p.leadTypeId), p.id).toBe(true));
  });

  it('answers only defined custom fields, with values from their lists', () => {
    const defs = new Map(CUSTOM_FIELDS.map((f) => [f.id, f]));
    const records = [
      ...STAKEHOLDERS.map((r) => ['stakeholder', r] as const),
      ...CLIENTS.map((r) => ['organisation', r] as const),
      ...PROJECTS.map((r) => ['project', r] as const),
    ];
    for (const [type, record] of records) {
      for (const [fieldId, values] of Object.entries(record.fields ?? {})) {
        const def = defs.get(fieldId);
        expect(def?.appliesTo.includes(type), `${record.id} ${fieldId}`).toBe(true);
        const options = ids(CONFIG_LISTS[`cf_${fieldId}`]);
        values.forEach((v) => expect(options.has(v), `${record.id} ${fieldId}=${v}`).toBe(true));
      }
    }
  });

  it('rates every active person and organisation 0–5 on both levels', () => {
    const valid = (v: number | undefined): boolean => v !== undefined && v >= 0 && v <= 5;
    for (const r of [
      ...STAKEHOLDERS.filter((p) => !p.archived),
      ...CLIENTS.filter((c) => !c.archived),
    ]) {
      expect(valid(r.relationshipLevel) && valid(r.importanceLevel), r.id).toBe(true);
    }
  });

  it('keeps level history consistent with current levels', () => {
    const subjects = [
      ...STAKEHOLDERS.map((s) => ['stakeholder', s] as const),
      ...CLIENTS.map((c) => ['organisation', c] as const),
    ];
    for (const [subjectType, record] of subjects) {
      for (const level of ['relationship', 'importance'] as const) {
        const last = LEVEL_HISTORY.filter(
          (h) => h.subjectType === subjectType && h.subjectId === record.id && h.level === level,
        )
          .sort((a, b) => a.changedAt.localeCompare(b.changedAt))
          .at(-1);
        const current =
          level === 'relationship' ? record.relationshipLevel : record.importanceLevel;
        if (last) expect(last.to, `${record.id} ${level}`).toBe(current);
      }
    }
  });

  it('keeps tag names within 20 characters', () =>
    (CONFIG_LISTS.tags ?? []).forEach((t) =>
      expect(t.name.length, t.name).toBeLessThanOrEqual(20),
    ));

  it('names six fixed levels (0–5) for relationship and importance', () => {
    expect(CONFIG_LISTS.relationshipLevels?.map((l) => l.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(CONFIG_LISTS.importanceLevels?.map((l) => l.order)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('includes the scenarios the CRM screens rely on', () => {
    expect(
      STAKEHOLDERS.filter((s) => s.isMainContact && !s.archived).length,
    ).toBeGreaterThanOrEqual(2);
    expect(STAKEHOLDERS.some((s) => s.archived)).toBe(true);
    expect(ACTIONS.some((a) => a.touchpointId && !a.completedAt)).toBe(true);
    expect(ACTIONS.some((a) => !a.touchpointId)).toBe(true);
    expect(ACTIONS.some((a) => a.completedAt)).toBe(true);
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
