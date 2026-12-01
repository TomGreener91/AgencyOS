<template>
  <nav aria-label="Breadcrumb">
    <ol class="flex flex-wrap items-center gap-1 text-sm text-slate-600">
      <li>
        <RouterLink :to="{ name: 'crm-organisations' }" class="crumb-link">{{
          rootLabel
        }}</RouterLink>
      </li>
      <li v-for="unit in trail" :key="unit.id" class="flex items-center gap-1">
        <ChevronRight class="h-3.5 w-3.5 text-slate-400 rtl:-scale-x-100" aria-hidden="true" />
        <RouterLink
          :to="{ name: 'organisation-detail', params: { organisationId: unit.id } }"
          class="crumb-link"
        >
          {{ unit.name }}
        </RouterLink>
      </li>
      <li v-if="current" class="flex items-center gap-1">
        <ChevronRight class="h-3.5 w-3.5 text-slate-400 rtl:-scale-x-100" aria-hidden="true" />
        <span aria-current="page" class="font-semibold text-slate-900">{{ current }}</span>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
  import { ChevronRight } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import { ancestorsOf } from '@/utils/orgTree';

  const props = withDefaults(
    defineProps<{ organisationId?: string; current?: string; includeUnit?: boolean }>(),
    { organisationId: undefined, current: undefined, includeUnit: true },
  );

  const { orgIndex } = storeToRefs(useCrmStore());
  const { crm } = useCrmSettings();

  const rootLabel = computed(() => `${crm.value.organisationLabel}s`);

  const trail = computed(() => {
    if (!props.organisationId) return [];
    const unit = orgIndex.value.byId.get(props.organisationId);
    if (!unit) return [];
    const ancestors = ancestorsOf(unit.id, orgIndex.value);
    return props.includeUnit ? [...ancestors, unit] : ancestors;
  });
</script>
