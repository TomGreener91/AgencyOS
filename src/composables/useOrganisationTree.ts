import { storeToRefs } from 'pinia';
import { computed, ref, type InjectionKey } from 'vue';
import { useCrmRollupData } from '@/composables/useCrmRollupData';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Organisation } from '@/types';
import { countsByUnit } from '@/utils/orgRollups';
import { filterTreeIds, resolveRelationship } from '@/utils/orgTree';

/**
 * Holds organisation tree state: search, expansion, archive visibility, per-node counts and unit actions.
 */
export const useOrganisationTree = () => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { orgIndex } = storeToRefs(crmStore);
  const rollupData = useCrmRollupData();

  const query = ref('');
  const showArchived = ref(false);
  const expanded = ref(new Set<string>());

  const canEdit = computed(
    () =>
      authStore.hasAccess('crm', 'edit_organisation') ||
      authStore.hasAccess('crm', 'create_organisation'),
  );

  const matches = computed(() => filterTreeIds(query.value, orgIndex.value));

  const isVisible = (unit: Organisation): boolean =>
    matches.value.has(unit.id) && (showArchived.value || !unit.archived);

  const childrenOf = (id: string | null): Organisation[] =>
    (orgIndex.value.children.get(id) ?? []).filter(isVisible);

  const roots = computed(() => {
    const top = childrenOf(null);
    return {
      internal: top.filter((u) => resolveRelationship(u.id, orgIndex.value) === 'internal'),
      external: top.filter((u) => resolveRelationship(u.id, orgIndex.value) === 'external'),
    };
  });

  const counts = computed(() => countsByUnit(rollupData.value));

  /**
   * Reports whether a node's children are shown; searching expands every match path.
   */
  const isExpanded = (id: string): boolean => Boolean(query.value.trim()) || expanded.value.has(id);

  /**
   * Expands or collapses a node.
   */
  const toggle = (id: string): void => {
    const next = new Set(expanded.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    expanded.value = next;
  };

  /**
   * Archives or restores a unit (records keep their reference either way).
   */
  const toggleArchived = (unit: Organisation): Promise<{ ok: boolean }> =>
    crmStore.saveOrganisation({ ...unit, archived: !unit.archived });

  return {
    query,
    showArchived,
    canEdit,
    roots,
    counts,
    childrenOf,
    isExpanded,
    toggle,
    toggleArchived,
  };
};

export type OrganisationTree = ReturnType<typeof useOrganisationTree> & {
  openCreate: (parentId?: string) => void;
  openEdit: (unit: Organisation) => void;
  requestArchive: (unit: Organisation) => void;
};

export const ORGANISATION_TREE_KEY: InjectionKey<OrganisationTree> = Symbol('organisationTree');
