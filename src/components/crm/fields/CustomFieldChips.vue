<template>
  <span v-if="chips.length" class="inline-flex flex-wrap gap-1">
    <span
      v-for="chip in chips"
      :key="chip.id"
      class="tag-chip"
      :class="chip.classes"
      :title="`${chip.field}: ${chip.label}`"
    >
      {{ chip.label }}
    </span>
  </span>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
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

  /** Answers for fields marked "Show on cards", as small coloured chips. */
  const chips = computed(() =>
    configLists
      .fieldsForEntity(props.entity)
      .filter((f) => f.showOnCards)
      .flatMap((field) => {
        const own = props.values?.[field.id] ?? [];
        const values =
          own.length || !props.unitId
            ? own
            : resolveFieldValues(props.unitId, field, orgIndex.value).values;
        const names = configLists.lookup(customFieldListKey(field.id));
        return values.map((v) => {
          const item = names.get(v);
          const styles = UI_COLOR_MAP[item?.color ?? 'gray'];
          return {
            id: `${field.id}:${v}`,
            field: field.name,
            label: item?.name ?? v,
            classes: [styles.bg, styles.text],
          };
        });
      }),
  );
</script>
