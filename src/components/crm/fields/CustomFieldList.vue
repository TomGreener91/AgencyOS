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
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { CustomFieldValues, TaggableEntity } from '@/types';
  import { customFieldListKey, resolveFieldValues } from '@/utils/customFields';

  const props = withDefaults(
    defineProps<{ entity: TaggableEntity; values?: CustomFieldValues; unitId?: string }>(),
    { values: undefined, unitId: undefined },
  );

  const configLists = useConfigListsStore();
  const { orgIndex } = storeToRefs(useCrmStore());

  const rows = computed(() =>
    configLists.fieldsForEntity(props.entity).map((field) => {
      const own = props.values?.[field.id] ?? [];
      const resolved =
        !own.length && props.unitId
          ? resolveFieldValues(props.unitId, field, orgIndex.value)
          : { values: own };
      const names = configLists.lookup(customFieldListKey(field.id));
      return {
        id: field.id,
        name: field.name,
        value: resolved.values.map((v) => names.get(v)?.name ?? v).join(', '),
        inherited: Boolean(resolved.inheritedFromId),
      };
    }),
  );
</script>
