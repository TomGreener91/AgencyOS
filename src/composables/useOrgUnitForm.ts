import { storeToRefs } from 'pinia';
import { computed, ref } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useConfigStore } from '@/stores/config.store';
import { useCrmStore } from '@/stores/crm.store';
import type { Organisation, CustomFieldValues, OrganisationRelationship } from '@/types';
import {
  customFieldListKey,
  missingRequiredFields,
  resolveFieldValues,
} from '@/utils/customFields';
import { createEntityId } from '@/utils/id';
import { findDuplicateSibling, resolveInherited, wouldCreateCycle } from '@/utils/orgTree';

export type OrgUnitDraft = {
  name: string;
  parentId?: string;
  relationship: OrganisationRelationship;
  relationshipLevel?: number;
  importanceLevel?: number;
  sectorId: string;
  regionId?: string;
  status: Organisation['status'];
  contactEmail: string;
  phone: string;
  website: string;
  headquarters: string;
  ownerIds: string[];
  tagIds: string[];
  fields: CustomFieldValues;
};

type InheritField = 'sectorId' | 'regionId';

/**
 * Validates and saves an organisation unit (create, edit or move), with inherited-field hints.
 */
export const useOrgUnitForm = () => {
  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const { sectors, regions } = storeToRefs(useConfigStore());
  const draft = ref<OrgUnitDraft>(blank());
  const editing = ref<Organisation | null>(null);
  const error = ref<string | null>(null);
  const saving = ref(false);

  function blank(parentId?: string): OrgUnitDraft {
    return {
      name: '',
      parentId,
      relationship: 'external',
      sectorId: '',
      status: 'Active',
      contactEmail: '',
      phone: '',
      website: '',
      headquarters: '',
      ownerIds: [],
      tagIds: [],
      fields: {},
    };
  }

  /**
   * Resets the form for a new unit (optionally under a parent) or for editing an existing one.
   */
  const reset = (unit?: Organisation, parentId?: string): void => {
    editing.value = unit ?? null;
    error.value = null;
    draft.value = unit
      ? {
          name: unit.name,
          parentId: unit.parentId,
          relationship: unit.relationship ?? 'external',
          relationshipLevel: unit.relationshipLevel,
          importanceLevel: unit.importanceLevel,
          sectorId: unit.sectorId ?? '',
          regionId: unit.regionId,
          status: unit.status,
          contactEmail: unit.contactEmail ?? '',
          phone: unit.phone ?? '',
          website: unit.website ?? '',
          headquarters: unit.headquarters ?? '',
          ownerIds: [...unit.ownerIds],
          tagIds: [...(unit.tagIds ?? [])],
          fields: { ...(unit.fields ?? {}) },
        }
      : blank(parentId);
  };

  const isTopLevel = computed(() => !draft.value.parentId);

  /**
   * Names the value a field would inherit from the chosen parent, for placeholder hints.
   */
  const inheritedLabel = (field: InheritField): string | undefined => {
    if (!draft.value.parentId) return undefined;
    const { value } = resolveInherited(draft.value.parentId, field, crmStore.orgIndex);
    if (!value) return undefined;
    if (field === 'sectorId') return sectors.value.find((s) => s.id === value)?.name;
    return regions.value.find((r) => r.id === value)?.name;
  };

  /**
   * Names the custom field values a new or moved unit would inherit from its parent, by field id.
   */
  const inheritedFieldHints = computed<Record<string, string>>(() => {
    const parentId = draft.value.parentId;
    if (!parentId) return {};
    return Object.fromEntries(
      configLists
        .fieldsForEntity('organisation')
        .filter((f) => f.inheritInTree)
        .flatMap((f) => {
          const { values } = resolveFieldValues(parentId, f, crmStore.orgIndex);
          const names = configLists.lookup(customFieldListKey(f.id));
          const label = values.map((v) => names.get(v)?.name ?? v).join(', ');
          return label ? [[f.id, label]] : [];
        }),
    );
  });

  /**
   * Validates sibling names and moves, then saves the unit; resolves with the saved id.
   */
  const save = async (): Promise<string | null> => {
    const name = draft.value.name.trim().replace(/\s+/g, ' ');
    if (!name) {
      error.value = 'Name is required.';
      return null;
    }
    if (draft.value.relationshipLevel === undefined || draft.value.importanceLevel === undefined) {
      error.value = 'Choose a level of relationship and a level of importance.';
      return null;
    }
    const missing = missingRequiredFields(
      'organisation',
      configLists.customFields,
      draft.value.fields,
    );
    if (missing.length) {
      error.value = `Fill in: ${missing.join(', ')}.`;
      return null;
    }
    const index = crmStore.orgIndex;
    const id = editing.value?.id ?? createEntityId('cl');
    if (findDuplicateSibling(name, draft.value.parentId, index, id)) {
      error.value = 'A unit with this name already exists at this level.';
      return null;
    }
    if (editing.value && wouldCreateCycle(id, draft.value.parentId, index)) {
      error.value = 'A unit cannot be moved under itself or one of its own sub-units.';
      return null;
    }
    const d = draft.value;
    const record: Organisation = {
      ...(editing.value ?? {}),
      id,
      name,
      parentId: d.parentId,
      relationship: d.parentId ? undefined : d.relationship,
      relationshipLevel: d.relationshipLevel,
      importanceLevel: d.importanceLevel,
      sectorId: d.sectorId,
      regionId: d.regionId,
      status: d.status,
      contactEmail: d.contactEmail.trim(),
      phone: d.phone.trim() || undefined,
      website: d.website.trim() || undefined,
      headquarters: d.headquarters.trim() || undefined,
      ownerIds: d.ownerIds,
      tagIds: d.tagIds,
      fields: d.fields,
    };
    saving.value = true;
    const result = await crmStore.saveOrganisation(record);
    saving.value = false;
    if (!result.ok) {
      error.value = result.error ?? 'Unable to save.';
      return null;
    }
    return id;
  };

  return {
    draft,
    editing,
    error,
    saving,
    isTopLevel,
    reset,
    inheritedLabel,
    inheritedFieldHints,
    save,
  };
};
