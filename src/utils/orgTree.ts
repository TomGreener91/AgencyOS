import type { Organisation, OrganisationRelationship, SelectOption } from '@/types';
import { normaliseSearchText } from '@/utils/text';

export type OrgIndex = {
  byId: Map<string, Organisation>;
  children: Map<string | null, Organisation[]>;
};

type InheritableField = 'sectorId' | 'regionId';

const PATH_SEPARATOR = ' › ';

const normalise = normaliseSearchText;

/**
 * Indexes organisation units by id and by parent; units whose parent is unknown are treated as roots.
 */
export const buildOrgIndex = (organisations: Organisation[]): OrgIndex => {
  const byId = new Map(organisations.map((c) => [c.id, c]));
  const children = new Map<string | null, Organisation[]>();
  for (const organisation of organisations) {
    const key =
      organisation.parentId && byId.has(organisation.parentId) ? organisation.parentId : null;
    children.set(key, [...(children.get(key) ?? []), organisation]);
  }
  for (const list of children.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return { byId, children };
};

/**
 * Returns a unit's ancestors from the root down, excluding the unit; stops if a cycle is detected.
 */
export const ancestorsOf = (id: string, index: OrgIndex): Organisation[] => {
  const result: Organisation[] = [];
  const visited = new Set([id]);
  let current = index.byId.get(id);
  while (current?.parentId && index.byId.has(current.parentId) && !visited.has(current.parentId)) {
    const parent = index.byId.get(current.parentId) as Organisation;
    visited.add(parent.id);
    result.unshift(parent);
    current = parent;
  }
  return result;
};

/**
 * Builds the human-readable path of a unit, e.g. "Acme Group › Acme UK › Water".
 */
export const pathOf = (id: string, index: OrgIndex, separator = PATH_SEPARATOR): string => {
  const unit = index.byId.get(id);
  if (!unit) return '';
  return [...ancestorsOf(id, index), unit].map((c) => c.name).join(separator);
};

/**
 * Collects a unit and everything beneath it, skipping archived branches unless requested.
 */
export const descendantIdsOf = (
  id: string,
  index: OrgIndex,
  opts: { includeArchived?: boolean } = {},
): Set<string> => {
  const result = new Set<string>();
  if (!index.byId.has(id)) return result;
  const queue = [id];
  while (queue.length) {
    const current = queue.shift() as string;
    if (result.has(current)) continue;
    result.add(current);
    for (const child of index.children.get(current) ?? []) {
      if (child.archived && !opts.includeArchived) continue;
      queue.push(child.id);
    }
  }
  return result;
};

/**
 * Returns the top-level unit a unit belongs to (itself when it is top-level).
 */
export const rootOf = (id: string, index: OrgIndex): Organisation | undefined =>
  ancestorsOf(id, index)[0] ?? index.byId.get(id);

/**
 * Resolves whether a unit is internal or external from its top-level unit (default external).
 */
export const resolveRelationship = (id: string, index: OrgIndex): OrganisationRelationship =>
  rootOf(id, index)?.relationship ?? 'external';

/**
 * Resolves a field from the unit or its nearest ancestor that sets it.
 */
export const resolveInherited = (
  id: string,
  field: InheritableField,
  index: OrgIndex,
): { value?: string; inheritedFromId?: string } => {
  const own = index.byId.get(id)?.[field];
  if (own) return { value: own };
  const ancestor = [...ancestorsOf(id, index)].reverse().find((a) => a[field]);
  return ancestor ? { value: ancestor[field], inheritedFromId: ancestor.id } : {};
};

/**
 * Reports whether re-parenting a unit would place it under itself or one of its descendants.
 */
export const wouldCreateCycle = (
  unitId: string,
  newParentId: string | undefined,
  index: OrgIndex,
): boolean => {
  if (!newParentId) return false;
  if (newParentId === unitId) return true;
  return ancestorsOf(newParentId, index).some((a) => a.id === unitId);
};

/**
 * Finds the deepest unit that contains every given unit, if they share a tree.
 */
export const lowestCommonAncestor = (ids: string[], index: OrgIndex): string | undefined => {
  const chains = ids
    .filter((id) => index.byId.has(id))
    .map((id) => [...ancestorsOf(id, index).map((a) => a.id), id]);
  if (chains.length === 0 || chains.length !== ids.length) return undefined;
  let common: string | undefined;
  for (let depth = 0; depth < chains[0].length; depth += 1) {
    const candidate = chains[0][depth];
    if (!chains.every((chain) => chain[depth] === candidate)) break;
    common = candidate;
  }
  return common;
};

/**
 * Returns ids of units whose name matches the query, plus their ancestors, for expanding a tree search.
 */
export const filterTreeIds = (query: string, index: OrgIndex): Set<string> => {
  const q = normalise(query);
  if (!q) return new Set(index.byId.keys());
  const result = new Set<string>();
  for (const unit of index.byId.values()) {
    if (!normalise(unit.name).includes(q)) continue;
    result.add(unit.id);
    for (const ancestor of ancestorsOf(unit.id, index)) result.add(ancestor.id);
  }
  return result;
};

const isHiddenByArchive = (unit: Organisation, index: OrgIndex): boolean =>
  Boolean(unit.archived) || ancestorsOf(unit.id, index).some((a) => a.archived);

/**
 * Builds picker options labelled by name with the parent path as sub-label, sorted by full path.
 */
export const buildOrgOptions = (
  index: OrgIndex,
  opts: {
    includeArchived?: boolean;
    keepId?: string;
    excludeSubtreeOf?: string;
    relationship?: OrganisationRelationship;
  } = {},
): SelectOption[] => {
  const excluded = opts.excludeSubtreeOf
    ? descendantIdsOf(opts.excludeSubtreeOf, index, { includeArchived: true })
    : new Set<string>();
  return [...index.byId.values()]
    .filter((unit) => {
      if (excluded.has(unit.id)) return false;
      if (opts.relationship && resolveRelationship(unit.id, index) !== opts.relationship) {
        return false;
      }
      if (unit.id === opts.keepId) return true;
      return opts.includeArchived || !isHiddenByArchive(unit, index);
    })
    .map((unit) => {
      const ancestors = ancestorsOf(unit.id, index);
      return {
        option: {
          id: unit.id,
          label: unit.name,
          subLabel: ancestors.length
            ? ancestors.map((a) => a.name).join(PATH_SEPARATOR)
            : undefined,
        } satisfies SelectOption,
        sortKey: pathOf(unit.id, index),
      };
    })
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((entry) => entry.option);
};

/**
 * Finds a sibling unit with the same name (ignoring case and spacing) under the same parent.
 */
export const findDuplicateSibling = (
  name: string,
  parentId: string | undefined,
  index: OrgIndex,
  excludeId?: string,
): Organisation | undefined => {
  const target = normalise(name);
  const key = parentId && index.byId.has(parentId) ? parentId : null;
  return (index.children.get(key) ?? []).find(
    (sibling) => sibling.id !== excludeId && normalise(sibling.name) === target,
  );
};
