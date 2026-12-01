<template>
  <AppCard title="Where It Came From" description="The people this project came through.">
    <template #action>
      <button
        v-if="canEdit"
        type="button"
        class="btn-secondary px-3 py-1.5 text-xs"
        @click="formOpen = true"
      >
        <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Edit</span>
      </button>
    </template>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr]">
      <div>
        <p
          v-if="singleThreaded"
          role="status"
          class="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
        >
          <TriangleAlert class="h-4 w-4 shrink-0" aria-hidden="true" />
          Relies on
          {{ people.length === 0 ? 'no relationships' : 'a single relationship' }} — consider
          widening our contacts.
        </p>
        <p v-if="people.length === 0" class="muted">
          Nobody linked yet. Add the people this project came through.
        </p>
        <div v-else class="grid gap-2 sm:grid-cols-2">
          <PersonCard v-for="person in people" :key="person.id" :person="person" />
        </div>
      </div>

      <div>
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <span v-if="influenced" class="tag-chip bg-emerald-50 text-emerald-700"
            >Influenced by our relationships</span
          >
          <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
        </div>
        <dl class="space-y-2 text-sm">
          <div v-for="row in details" :key="row.label" class="flex justify-between gap-3">
            <dt class="text-slate-600">{{ row.label }}</dt>
            <dd class="text-end font-medium text-slate-900">{{ row.value || '—' }}</dd>
          </div>
          <CustomFieldList
            entity="project"
            :values="project.fields"
            :unit-id="project.organisationId"
          />
        </dl>
      </div>
    </div>

    <ProjectRelationshipFormModal
      :is-open="formOpen"
      :project="project"
      @close="formOpen = false"
    />
  </AppCard>
</template>

<script setup lang="ts">
  import { Edit2, TriangleAlert } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, toRef, watch } from 'vue';
  import CustomFieldList from '@/components/crm/fields/CustomFieldList.vue';
  import PersonCard from '@/components/crm/organisations/PersonCard.vue';
  import ProjectRelationshipFormModal from '@/components/crm/pipeline/ProjectRelationshipFormModal.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useProjectRelationships } from '@/composables/useProjectRelationships';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ConfigItem, Project } from '@/types';

  const props = defineProps<{ project: Project }>();
  const emit = defineEmits<{ updated: [project: Project] }>();

  const RELATIONSHIP_KEYS = [
    'personIds',
    'involvedAt',
    'strategicValue',
    'leadStaffId',
    'tagIds',
    'fields',
  ] as const satisfies readonly (keyof Project)[];

  const configLists = useConfigListsStore();
  const { projectLookup } = storeToRefs(useCrmStore());
  const formOpen = ref(false);
  const { people, influenced, singleThreaded, details, canEdit } = useProjectRelationships(
    toRef(props, 'project'),
  );

  // Keep the page's copy in step with relationship edits made through the CRM store
  // (edit form, background refresh), so later project saves don't revert them.
  const storeFields = computed(() => {
    const stored = projectLookup.value.get(props.project.id);
    return stored ? Object.fromEntries(RELATIONSHIP_KEYS.map((k) => [k, stored[k]])) : null;
  });
  watch(
    () => JSON.stringify(storeFields.value),
    () => {
      if (storeFields.value) emit('updated', { ...props.project, ...storeFields.value });
    },
  );

  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (props.project.tagIds ?? [])
      .map((id) => lookup.get(id))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });
</script>
