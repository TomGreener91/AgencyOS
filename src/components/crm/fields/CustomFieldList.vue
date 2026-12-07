<template>
  <div v-for="row in rows" :key="row.id" class="flex justify-between gap-3">
    <dt class="text-slate-600">{{ row.name }}</dt>
    <dd class="text-end font-medium text-slate-900">
      {{ row.value || '—' }}
      <span v-if="row.inherited" class="text-xs font-normal text-slate-500">(inherited)</span>
    </dd>
  </div>
</template>

<script setup lang="ts">
  import { useCustomFieldRows } from '@/composables/useCustomFieldRows';
  import type { CustomFieldValues, TaggableEntity } from '@/types';

  const props = withDefaults(
    defineProps<{ entity: TaggableEntity; values?: CustomFieldValues; unitId?: string }>(),
    { values: undefined, unitId: undefined },
  );

  const rows = useCustomFieldRows(
    props.entity,
    () => props.values,
    () => props.unitId,
  );
</script>
