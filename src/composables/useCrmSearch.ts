import { storeToRefs } from 'pinia';
import { computed, onMounted, ref, watch, type Ref } from 'vue';
import { useRouter } from 'vue-router';
import { useCrmStore } from '@/stores/crm.store';
import { useFeaturesStore } from '@/stores/features.store';
import { searchCrm, type CrmSearchResult } from '@/utils/crmSearch';

const ROUTES: Record<CrmSearchResult['kind'], { name: string; param: string }> = {
  person: { name: 'crm-person', param: 'personId' },
  organisation: { name: 'organisation-detail', param: 'organisationId' },
  project: { name: 'project-detail', param: 'projectId' },
};

const isEditable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Drives the CRM quick search: ranking, keyboard navigation, the "/" shortcut and routing to results.
 */
export const useCrmSearch = (inputRef: Ref<HTMLInputElement | null>) => {
  const router = useRouter();
  const crmStore = useCrmStore();
  const features = useFeaturesStore();
  const { people, projects, orgIndex } = storeToRefs(crmStore);
  const query = ref('');
  const highlighted = ref(0);
  const isOpen = ref(false);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const results = computed(() =>
    searchCrm(query.value, {
      index: orgIndex.value,
      people:
        features.isEnabled('crm.tabs.people') && router.hasRoute(ROUTES.person.name)
          ? people.value
          : [],
      projects:
        features.isEnabled('crm.search.projects') &&
        features.isEnabled('pages.projects') &&
        router.hasRoute(ROUTES.project.name)
          ? projects.value
          : [],
    }),
  );

  watch(query, () => {
    highlighted.value = 0;
    isOpen.value = true;
  });

  /**
   * Opens the selected result and resets the search box.
   */
  const go = (result: CrmSearchResult): void => {
    const target = ROUTES[result.kind];
    void router.push({ name: target.name, params: { [target.param]: result.id } });
    query.value = '';
    isOpen.value = false;
    inputRef.value?.blur();
  };

  /**
   * Handles arrow, Enter and Escape keys inside the search box.
   */
  const onKeydown = (event: KeyboardEvent): void => {
    const count = results.value.length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      highlighted.value = (highlighted.value + 1) % count;
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      highlighted.value = (highlighted.value - 1 + count) % count;
    } else if (event.key === 'Enter' && count) {
      event.preventDefault();
      go(results.value[highlighted.value]);
    } else if (event.key === 'Escape') {
      isOpen.value = false;
      inputRef.value?.blur();
    }
  };

  /**
   * Focuses the search box when "/" is pressed outside an editable field.
   */
  const onGlobalKeydown = (event: KeyboardEvent): void => {
    if (event.key !== '/' || isEditable(event.target)) return;
    event.preventDefault();
    inputRef.value?.focus();
  };

  return { query, results, highlighted, isOpen, go, onKeydown, onGlobalKeydown };
};
