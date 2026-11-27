import type { Opportunity, Stakeholder } from '@/types';
import { ancestorsOf, pathOf, type OrgIndex } from '@/utils/orgTree';
import { normaliseSearchText } from '@/utils/text';

export { normaliseSearchText };

export type CrmSearchResult = {
  kind: 'person' | 'organisation' | 'opportunity';
  id: string;
  label: string;
  subLabel?: string;
  score: number;
};

type Candidate = Omit<CrmSearchResult, 'score'> & { haystack: string };

const scoreCandidate = (
  name: string,
  haystack: string,
  query: string,
  tokens: string[],
): number => {
  if (name === query) return 3;
  if (name.startsWith(query)) return 2;
  if (name.split(' ').some((word) => word.startsWith(query))) return 1.5;
  if (name.includes(query)) return 1;
  if (tokens.every((token) => haystack.includes(token))) return 0.5;
  return 0;
};

const isUnitVisible = (id: string | undefined, index: OrgIndex): boolean => {
  if (!id) return true;
  const unit = index.byId.get(id);
  if (!unit) return true;
  return !unit.archived && !ancestorsOf(id, index).some((a) => a.archived);
};

const unitPath = (id: string | undefined, index: OrgIndex): string | undefined =>
  id && index.byId.has(id) ? pathOf(id, index) : undefined;

/**
 * Ranks people, organisation units and opportunities against a query for the CRM quick search.
 */
export const searchCrm = (
  query: string,
  sources: { stakeholders: Stakeholder[]; index: OrgIndex; opportunities: Opportunity[] },
  limit = 8,
): CrmSearchResult[] => {
  const q = normaliseSearchText(query);
  if (!q) return [];
  const tokens = q.split(' ');
  const { index } = sources;

  const candidates: Candidate[] = [
    ...[...index.byId.values()]
      .filter((unit) => isUnitVisible(unit.id, index))
      .map((unit) => {
        const ancestors = ancestorsOf(unit.id, index).map((a) => a.name);
        return {
          kind: 'organisation' as const,
          id: unit.id,
          label: unit.name,
          subLabel: ancestors.length ? ancestors.join(' › ') : undefined,
          haystack: [...ancestors, unit.name].join(' › '),
        };
      }),
    ...sources.stakeholders
      .filter((s) => !s.archived)
      .map((s) => {
        const path = unitPath(s.clientId, index);
        return {
          kind: 'person' as const,
          id: s.id,
          label: s.fullName,
          subLabel: [s.jobTitle, path].filter(Boolean).join(' · ') || undefined,
          haystack: [s.fullName, s.jobTitle, s.email, path].filter(Boolean).join(' '),
        };
      }),
    ...sources.opportunities
      .filter((o) => !o.archived)
      .map((o) => {
        const path = unitPath(o.clientId, index);
        return {
          kind: 'opportunity' as const,
          id: o.id,
          label: o.name,
          subLabel: path,
          haystack: [o.name, o.externalRef, path].filter(Boolean).join(' '),
        };
      }),
  ];

  return candidates
    .map(({ haystack, ...rest }) => ({
      ...rest,
      score: scoreCandidate(
        normaliseSearchText(rest.label),
        normaliseSearchText(haystack),
        q,
        tokens,
      ),
    }))
    .filter((result) => result.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.label.localeCompare(b.label) ||
        (a.subLabel ?? '').localeCompare(b.subLabel ?? ''),
    )
    .slice(0, limit);
};
