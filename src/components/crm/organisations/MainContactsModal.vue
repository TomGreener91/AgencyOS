<template>
  <AppModal :is-open="isOpen" title="Main Contacts" max-width="max-w-md" @close="emit('close')">
    <p class="muted mb-3 text-sm">
      Choose who we mainly deal with here. People are added in the People section.
    </p>
    <AppSearchableSelect
      v-model="draft"
      :options="options"
      label="Main contacts"
      :placeholder="options.length ? 'Search people…' : 'No people here yet'"
      :disabled="options.length === 0"
    />
    <template #footer>
      <div class="flex justify-end gap-2">
        <AppButton @click="emit('close')">Cancel</AppButton>
        <AppButton variant="primary" @click="emit('save', draft)">Save</AppButton>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import type { SelectOption } from '@/types';

  const props = defineProps<{
    isOpen: boolean;
    /** The people a main contact can be chosen from. */
    options: SelectOption[];
    selectedIds: string[];
  }>();
  const emit = defineEmits<{ close: []; save: [ids: string[]] }>();

  const draft = ref<string[]>([]);

  // Each opening starts from the saved choice, so Cancel discards any changes.
  watch(
    () => props.isOpen,
    (open) => {
      if (open) draft.value = [...props.selectedIds];
    },
    { immediate: true },
  );
</script>
