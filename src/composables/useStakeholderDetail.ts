import { storeToRefs } from 'pinia';
import { computed, type Ref } from 'vue';
import { useReferenceRecord } from '@/composables/useReferenceRecord';
import { useTagContext } from '@/composables/useTagContext';
import { useAuthStore } from '@/stores/auth.store';
import { useCrmStore } from '@/stores/crm.store';
import type { ResourceLink, Stakeholder } from '@/types';
import { connectionsFor } from '@/utils/connections';
import { ancestorsOf, pathOf } from '@/utils/orgTree';
import { inheritedAlertSources } from '@/utils/tags';

/**
 * Drives the person profile: the record, its unit context, alerts, connections and inline edits.
 */
export const useStakeholderDetail = (id: Ref<string>) => {
  const crmStore = useCrmStore();
  const authStore = useAuthStore();
  const { stakeholders, stakeholderLookup, orgIndex, isLoaded } = storeToRefs(crmStore);
  const tagContext = useTagContext();

  const { record: stakeholder } = useReferenceRecord<Stakeholder>(
    'stakeholders',
    id,
    () => stakeholderLookup.value.get(id.value),
    () => isLoaded.value,
  );
  const unit = computed(() =>
    stakeholder.value ? orgIndex.value.byId.get(stakeholder.value.clientId) : undefined,
  );
  const unitPath = computed(() =>
    stakeholder.value ? pathOf(stakeholder.value.clientId, orgIndex.value) : '',
  );
  // A record fetched before the store loaded isn't held, and saving it would take the create path.
  const isHeld = computed(() => stakeholderLookup.value.has(id.value));
  const canEdit = computed(
    () =>
      isLoaded.value &&
      isHeld.value &&
      (authStore.hasAccess('crm', 'manage_contacts') || authStore.hasAccess('crm', 'edit_client')),
  );

  // Alert tags on the person's organisation chain show beside their own tags, keyed to the
  // nearest unit that carries them, so a risk on the organisation is never hidden on the profile.
  const inheritedAlertTags = computed<Record<string, string>>(() => {
    const person = stakeholder.value;
    if (!person) return {};
    const chain = [
      ...ancestorsOf(person.clientId, orgIndex.value),
      ...(unit.value ? [unit.value] : []),
    ];
    return inheritedAlertSources(chain, person.tagIds, tagContext.value);
  });
  const headerTagIds = computed(() => [
    ...(stakeholder.value?.tagIds ?? []),
    ...Object.keys(inheritedAlertTags.value),
  ]);

  const connections = computed(() => connectionsFor(id.value, stakeholders.value));

  const patch = async (changes: Partial<Stakeholder>): Promise<void> => {
    if (!stakeholder.value) return;
    await crmStore.saveStakeholder(
      { ...stakeholder.value, ...changes },
      Object.keys(changes) as (keyof Stakeholder)[],
    );
  };

  /** Saves the playbook answers. */
  const savePlaybook = (playbook: Record<string, string>): Promise<void> => patch({ playbook });
  /** Saves the outgoing connections list. */
  const saveConnections = (connections: Stakeholder['connections']): Promise<void> =>
    patch({ connections });
  /** Saves the person's links. */
  const saveLinks = (links: ResourceLink[]): Promise<void> => patch({ links });
  /** Flips the main-contact flag. */
  const toggleMainContact = (): Promise<void> =>
    patch({ isMainContact: !stakeholder.value?.isMainContact });
  /** Archives or restores the person; their touchpoints and history are kept. */
  const toggleArchived = (): Promise<void> => patch({ archived: !stakeholder.value?.archived });
  /** Sets the person's relationship or importance level, recording the change in their history. */
  const setLevel = (level: 'relationshipLevel' | 'importanceLevel', value: number): Promise<void> =>
    patch({ [level]: value });

  return {
    stakeholder,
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
