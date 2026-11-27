<template>
  <AppSearchableSelect
    :id="id"
    :label="required ? `${label} *` : label"
    :placeholder="placeholder"
    :options="options"
    :model-value="modelValue ? [modelValue] : []"
    :multi="false"
    :disabled="disabled"
    @update:model-value="(ids) => emit('update:modelValue', ids[0])"
  />
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, onMounted } from 'vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { OrganisationRelationship } from '@/types';
  import { buildOrgOptions } from '@/utils/orgTree';

  const props = withDefaults(
    defineProps<{
      modelValue?: string;
      label: string;
      relationship?: OrganisationRelationship;
      excludeSubtreeOf?: string;
      includeArchived?: boolean;
      required?: boolean;
      disabled?: boolean;
      placeholder?: string;
      id?: string;
    }>(),
    {
      modelValue: undefined,
      relationship: undefined,
      excludeSubtreeOf: undefined,
      includeArchived: false,
      required: false,
      disabled: false,
      placeholder: 'Search organisations…',
      id: undefined,
    },
  );

  const emit = defineEmits<{ 'update:modelValue': [value: string | undefined] }>();

  const crmStore = useCrmStore();
  const { orgIndex } = storeToRefs(crmStore);

  onMounted(() => {
    void crmStore.ensureLoaded();
  });

  const options = computed(() =>
    buildOrgOptions(orgIndex.value, {
      includeArchived: props.includeArchived,
      keepId: props.modelValue,
      excludeSubtreeOf: props.excludeSubtreeOf,
      relationship: props.relationship,
    }),
  );
</script>
