import type { ActionItem, Client, Engagement, Project, Quote, Stakeholder } from '@/types';
import {
  derivePersonActivity,
  sameValue,
  scopeContextFromIndex,
  scopeFieldsFor,
  type CrmCollection,
} from '@/utils/crmDerived';
import type { OrgIndex } from '@/utils/orgTree';
import { isInfluenced } from '@/utils/pipeline';
import { calculateApprovedProjectBudget } from '@/utils/project';

/** One stored derived field that disagrees with the value recomputed from the full arrays. */
export type ParityMismatch = {
  collection: CrmCollection;
  id: string;
  field: string;
  stored: unknown;
  expected: unknown;
};

type ParityData = {
  clients: Client[];
  stakeholders: Stakeholder[];
  projects: Project[];
  engagements: Engagement[];
  actions: ActionItem[];
  quotes?: Quote[];
};

type ParityContext = { index: OrgIndex; isMeetingType: (typeId?: string) => boolean };

/** Recomputes every trigger-derived field from the full arrays, so a dev can spot a stored value that drifted. */
export function checkDerivedParity(data: ParityData, ctx: ParityContext): ParityMismatch[] {
  const mismatches: ParityMismatch[] = [];
  const compare = (
    collection: CrmCollection,
    id: string,
    field: string,
    stored: unknown,
    expected: unknown,
  ): void => {
    if (!sameValue(stored, expected)) mismatches.push({ collection, id, field, stored, expected });
  };

  const scope = scopeContextFromIndex(ctx.index, new Map(data.stakeholders.map((s) => [s.id, s])));
  const openByTouchpoint = new Set(
    data.actions.filter((a) => !a.completedAt && a.touchpointId).map((a) => a.touchpointId),
  );
  const subjectById = new Map(data.engagements.map((e) => [e.id, e.subject]));
  const latestByUnit = new Map<string, string>();

  for (const e of data.engagements) {
    const { unitIds, scopeIds } = scopeFieldsFor(e, scope);
    compare('engagements', e.id, 'scopeIds', e.scopeIds, scopeIds);
    compare('engagements', e.id, 'unitIds', e.unitIds, unitIds);
    compare('engagements', e.id, 'hasOpenActions', e.hasOpenActions, openByTouchpoint.has(e.id));
    for (const unitId of unitIds) {
      const latest = latestByUnit.get(unitId);
      if (!latest || e.date > latest) latestByUnit.set(unitId, e.date);
    }
  }

  for (const a of data.actions) {
    const { unitIds, scopeIds } = scopeFieldsFor(a, scope);
    compare('actions', a.id, 'open', a.open, !a.completedAt);
    compare('actions', a.id, 'scopeIds', a.scopeIds, scopeIds);
    compare('actions', a.id, 'unitIds', a.unitIds, unitIds);
    compare(
      'actions',
      a.id,
      'touchpointSubject',
      a.touchpointSubject,
      a.touchpointId ? subjectById.get(a.touchpointId) : undefined,
    );
  }

  for (const s of data.stakeholders) {
    const expected = derivePersonActivity(s.id, data.engagements, data.actions, ctx.isMeetingType);
    for (const field of [
      'lastTouchpointAt',
      'nextStepDueAt',
      'firstTouchpointAt',
      'firstMeetingAt',
    ] as const) {
      compare('stakeholders', s.id, field, s[field], expected[field]);
    }
  }

  for (const c of data.clients) {
    compare('clients', c.id, 'lastTouchpointAt', c.lastTouchpointAt, latestByUnit.get(c.id));
  }

  for (const p of data.projects) {
    compare('projects', p.id, 'influenced', p.influenced, isInfluenced(p, data.engagements));
    if (data.quotes) {
      const own = data.quotes.filter((q) => q.projectId === p.id);
      compare(
        'projects',
        p.id,
        'approvedRevenue',
        p.approvedRevenue,
        calculateApprovedProjectBudget(own),
      );
    }
  }

  return mismatches;
}
