import { ref } from 'vue';
import { useConfigListsStore } from '@/stores/configLists.store';
import { useCrmStore } from '@/stores/crm.store';
import type { ContactCadence, CustomFieldValues, Stakeholder } from '@/types';
import { missingRequiredFields } from '@/utils/customFields';
import { createEntityId } from '@/utils/id';

export type StakeholderDraft = {
  fullName: string;
  clientId?: string;
  jobTitle: string;
  email: string;
  phone: string;
  profileUrl: string;
  isMainContact: boolean;
  ownerId?: string;
  supportingOwnerIds: string[];
  relationshipLevel?: number;
  importanceLevel?: number;
  cadence?: ContactCadence;

  sectorIds: string[];
  regionId?: string;
  fields: CustomFieldValues;
  tagIds: string[];
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const blank = (clientId?: string): StakeholderDraft => ({
  fullName: '',
  clientId,
  jobTitle: '',
  email: '',
  phone: '',
  profileUrl: '',
  isMainContact: false,
  supportingOwnerIds: [],
  sectorIds: [],
  tagIds: [],
  fields: {},
});

/**
 * Validates and saves a person; journey stage changes go through the stage-history path.
 */
export const useStakeholderForm = () => {
  const configLists = useConfigListsStore();
  const crmStore = useCrmStore();
  const draft = ref<StakeholderDraft>(blank());
  const editing = ref<Stakeholder | null>(null);
  const error = ref<string | null>(null);
  const saving = ref(false);

  /**
   * Resets the form for a new person (optionally in a unit) or for editing an existing one.
   */
  const reset = (person?: Stakeholder | null, presetClientId?: string): void => {
    editing.value = person ?? null;
    error.value = null;
    draft.value = person
      ? {
          fullName: person.fullName,
          clientId: person.clientId,
          jobTitle: person.jobTitle ?? '',
          email: person.email ?? '',
          phone: person.phone ?? '',
          profileUrl: person.profileUrl ?? '',
          isMainContact: person.isMainContact,
          ownerId: person.ownerId,
          supportingOwnerIds: [...person.supportingOwnerIds],
          relationshipLevel: person.relationshipLevel,
          importanceLevel: person.importanceLevel,
          cadence: person.cadence,

          sectorIds: [...person.sectorIds],
          regionId: person.regionId,
          fields: { ...(person.fields ?? {}) },
          tagIds: [...person.tagIds],
        }
      : blank(presetClientId);
  };

  const validate = (d: StakeholderDraft): string | null => {
    if (!d.fullName.trim()) return 'Name is required.';
    if (!d.clientId) return 'Choose the organisation or department they belong to.';
    if (d.relationshipLevel === undefined) return 'Choose a level of relationship.';
    if (d.importanceLevel === undefined) return 'Choose a level of importance.';
    const missing = missingRequiredFields('stakeholder', configLists.customFields, d.fields);
    if (missing.length) return `Fill in: ${missing.join(', ')}.`;
    if (d.email.trim() && !EMAIL.test(d.email.trim())) return 'Enter a valid email address.';
    if (d.profileUrl.trim() && !/^https?:\/\//i.test(d.profileUrl.trim())) {
      return 'Profile link must start with http:// or https://.';
    }
    return null;
  };

  /**
   * Saves the person and records any journey stage change; resolves with the saved id.
   */
  const save = async (): Promise<string | null> => {
    const d = draft.value;
    error.value = validate(d);
    if (error.value) return null;
    const base = editing.value;
    const trimmed = (value: string): string | undefined => value.trim() || undefined;
    const record: Stakeholder = {
      ...(base ?? {
        id: createEntityId('pp'),
        connections: [],
        playbook: {},
        links: [],
        roleHistory: [],
        createdAt: '',
        createdBy: '',
        updatedAt: '',
      }),
      fullName: d.fullName.trim(),
      clientId: d.clientId as string,
      jobTitle: trimmed(d.jobTitle),
      email: trimmed(d.email),
      phone: trimmed(d.phone),
      profileUrl: trimmed(d.profileUrl),
      isMainContact: d.isMainContact,
      ownerId: d.ownerId,
      supportingOwnerIds: d.supportingOwnerIds,
      relationshipLevel: d.relationshipLevel,
      importanceLevel: d.importanceLevel,
      cadence: d.cadence,

      sectorIds: d.sectorIds,
      regionId: d.regionId,
      fields: d.fields,
      tagIds: d.tagIds,
    };
    saving.value = true;
    try {
      const result = await crmStore.saveStakeholder(record);
      if (!result.ok) {
        error.value = result.error ?? 'Unable to save.';
        return null;
      }
      return record.id;
    } finally {
      saving.value = false;
    }
  };

  return { draft, editing, error, saving, reset, save };
};
