import { storeToRefs } from 'pinia';
import { computed, type Ref } from 'vue';
import { useReferenceRecord } from '@/composables/useReferenceRecord';
import { useTagContext } from '@/composables/useTagContext';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { ResourceLink, Person } from '@/types';
import { connectionsFor } from '@/utils/connections';
import { ancestorsOf, pathOf } from '@/utils/orgTree';
import { inheritedAlertSources } from '@/utils/tags';

/**
 * Drives the person profile: the record, its unit context, alerts, connections and inline edits.
 */
export const usePersonDetail = (id: Ref<string>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { people, personLookup, orgIndex, isLoaded } = storeToRefs(crmStore);
  const tagContext = useTagContext();

  const { record: person } = useReferenceRecord<Person>(
    'people',
    id,
    () => personLookup.value.get(id.value),
    () => isLoaded.value,
  );
  const unit = computed(() =>
    person.value ? orgIndex.value.byId.get(person.value.organisationId) : undefined,
  );
  const unitPath = computed(() =>
    person.value ? pathOf(person.value.organisationId, orgIndex.value) : '',
  );
  // A record fetched before the store loaded isn't held, and saving it would take the create path.
  const isHeld = computed(() => personLookup.value.has(id.value));
  const canEdit = computed(
    () =>
      isLoaded.value &&
      isHeld.value &&
      (authStore.hasAccess('crm', 'manage_contacts') ||
        authStore.hasAccess('crm', 'edit_organisation')),
  );

  // Alert tags on the person's organisation chain show beside their own tags, keyed to the
  // nearest unit that carries them, so a risk on the organisation is never hidden on the profile.
  const inheritedAlertTags = computed<Record<string, string>>(() => {
    const current = person.value;
    if (!current) return {};
    const chain = [
      ...ancestorsOf(current.organisationId, orgIndex.value),
      ...(unit.value ? [unit.value] : []),
    ];
    return inheritedAlertSources(chain, current.tagIds, tagContext.value);
  });
  const headerTagIds = computed(() => [
    ...(person.value?.tagIds ?? []),
    ...Object.keys(inheritedAlertTags.value),
  ]);

  const connections = computed(() => connectionsFor(id.value, people.value));

  const patch = async (changes: Partial<Person>): Promise<void> => {
    if (!person.value) return;
    await crmStore.savePerson(
      { ...person.value, ...changes },
      Object.keys(changes) as (keyof Person)[],
    );
  };

  /** Saves the playbook answers. */
  const savePlaybook = (playbook: Record<string, string>): Promise<void> => patch({ playbook });
  /** Saves the outgoing connections list. */
  const saveConnections = (connections: Person['connections']): Promise<void> =>
    patch({ connections });
  /** Saves the person's links. */
  const saveLinks = (links: ResourceLink[]): Promise<void> => patch({ links });
  /** Flips the main-contact flag. */
  const toggleMainContact = (): Promise<void> =>
    patch({ isMainContact: !person.value?.isMainContact });
  /** Archives or restores the person; their touchpoints are kept. */
  const toggleArchived = (): Promise<void> => patch({ archived: !person.value?.archived });
  /** Sets the person's relationship or importance level, recording the change in their history. */
  const setLevel = (level: 'relationshipLevel' | 'importanceLevel', value: number): Promise<void> =>
    patch({ [level]: value });

  return {
    person,
    unit,
    unitPath,
    isHeld,
    canEdit,
    headerTagIds,
    inheritedAlertTags,
    connections,
    savePlaybook,
    saveConnections,
    saveLinks,
    toggleMainContact,
    toggleArchived,
    setLevel,
  };
};
