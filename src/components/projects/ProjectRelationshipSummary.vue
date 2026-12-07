<template>
  <div class="space-y-2">
    <dl class="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
      <div class="flex min-w-0 items-baseline gap-1.5">
        <dt class="text-slate-500">People</dt>
        <dd v-if="people.length" class="text-slate-900">
          <template v-for="(person, i) in people" :key="person.id">
            <RouterLink
              v-if="linkPeople"
              :to="{ name: 'crm-person', params: { personId: person.id } }"
              class="crumb-link font-medium"
              >{{ person.fullName }}</RouterLink><span v-else class="font-medium">{{
              person.fullName
            }}</span
            ><span v-if="i < people.length - 1">, </span>
          </template>
        </dd>
        <dd v-else class="font-medium text-amber-800">None yet — edit the project to add one</dd>
      </div>
      <div v-for="row in details" :key="row.label" class="flex items-baseline gap-1.5">
        <dt class="text-slate-500">{{ row.label }}</dt>
        <dd class="font-medium text-slate-900">{{ row.value }}</dd>
      </div>
    </dl>
    <div v-if="tags.length || singleThreaded" class="flex flex-wrap items-center gap-2">
      <span
        v-if="singleThreaded"
        class="tag-chip inline-flex items-center gap-1 bg-amber-50 text-amber-900"
        title="Relies on one relationship or none; consider widening our contacts."
      >
        <TriangleAlert class="h-3.5 w-3.5" aria-hidden="true" />
        Single-threaded
      </span>
      <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { TriangleAlert } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onMounted } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import { useCustomFieldRows } from '@/composables/useCustomFieldRows';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ConfigItem, Person, Project } from '@/types';
  import { isSingleThreaded } from '@/utils/pipeline';

  const props = defineProps<{ project: Project; linkPeople: boolean }>();

  const STRATEGIC_VALUE_LABELS = { low: 'Low', medium: 'Medium', high: 'High' } as const;

  const configLists = useConfigListsStore();
  const crmStore = useCrmStore();
  const { personLookup } = storeToRefs(crmStore);
  const { staffName } = usePersonLabels();
  const fieldRows = useCustomFieldRows(
    'project',
    () => props.project.fields,
    () => props.project.organisationId,
  );

  onMounted(() => void crmStore.ensureLoaded());

  const people = computed(() =>
    (props.project.personIds ?? [])
      .map((id) => personLookup.value.get(id))
      .filter((p): p is Person => Boolean(p)),
  );
  const singleThreaded = computed(
    () => people.value.length > 0 && isSingleThreaded(props.project, personLookup.value),
  );
  const details = computed(() =>
    [
      { label: 'Our lead', value: staffName(props.project.leadStaffId) },
      {
        label: 'Strategic value',
        value: props.project.strategicValue && STRATEGIC_VALUE_LABELS[props.project.strategicValue],
      },
      ...fieldRows.value.map((row) => ({ label: row.name, value: row.value })),
    ].filter((row): row is { label: string; value: string } => Boolean(row.value)),
  );
  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (props.project.tagIds ?? [])
      .map((id) => lookup.get(id))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });
</script>
