<template>
  <form class="space-y-4" @submit.prevent="emit('update:modelValue', { ...draft })">
    <p v-if="sections.length === 0" class="muted">
      No playbook sections set up — add some in Admin › Lists › Playbook sections.
    </p>
    <label v-for="section in sections" :key="section.id" :for="`${id}-${section.id}`" class="block">
      <span class="label-base">
        {{ section.name }}
        <span v-if="section.archived" class="font-normal normal-case">(archived section)</span>
      </span>
      <textarea
        :id="`${id}-${section.id}`"
        v-model="draft[section.id]"
        rows="3"
        class="input-base"
        :readonly="!editable || section.archived"
      />
      <span v-if="section.description" class="muted mt-1 block">{{ section.description }}</span>
    </label>
    <div v-if="editable && sections.length" class="flex justify-end">
      <button type="submit" class="btn-primary" :disabled="!dirty">Save playbook</button>
    </div>
  </form>
</template>

<script setup lang="ts">
  import { computed, ref, useId, watch } from 'vue';
  import { useConfigListsStore } from '@/stores/configLists.store';

  const props = defineProps<{ modelValue: Record<string, string>; editable: boolean }>();
  const emit = defineEmits<{ 'update:modelValue': [value: Record<string, string>] }>();

  const id = useId();
  const configLists = useConfigListsStore();
  const draft = ref<Record<string, string>>({});

  watch(
    () => props.modelValue,
    (value) => {
      draft.value = { ...value };
    },
    { immediate: true, deep: true },
  );

  const sections = computed(() =>
    configLists
      .items('playbookSections', { includeArchived: true })
      .filter((s) => !s.archived || Boolean(props.modelValue[s.id]?.trim())),
  );

  const dirty = computed(() =>
    sections.value.some((s) => (draft.value[s.id] ?? '') !== (props.modelValue[s.id] ?? '')),
  );
</script>
