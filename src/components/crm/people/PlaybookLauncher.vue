<template>
  <button
    type="button"
    class="btn-secondary group"
    aria-haspopup="dialog"
    :title="summary"
    @click="open = true"
  >
    <BookOpen class="motion-icon-pop h-4 w-4 text-indigo-600" aria-hidden="true" />
    <span>Playbook</span>
    <span
      v-if="total"
      class="rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold"
      :class="filled ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'"
    >
      {{ filled }}/{{ total }}
    </span>
    <span class="sr-only">{{ summary }}</span>
  </button>

  <AppModal
    :is-open="open"
    :title="`${personName}'s playbook`"
    max-width="max-w-4xl"
    :dirty="dirty"
    @close="close"
  >
    <template #header-extra>
      <p class="muted mt-1">How to approach this person and what we want from the relationship.</p>
    </template>
    <PlaybookEditor
      v-model:dirty="dirty"
      :model-value="modelValue"
      :editable="editable"
      @update:model-value="save"
    />
  </AppModal>
</template>

<script setup lang="ts">
  import { BookOpen } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import PlaybookEditor from '@/components/crm/people/PlaybookEditor.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { useConfigListsStore } from '@/stores/configLists.store';

  const props = defineProps<{
    modelValue: Record<string, string>;
    personName: string;
    editable: boolean;
  }>();
  const emit = defineEmits<{ save: [value: Record<string, string>] }>();

  const open = ref(false);
  const dirty = ref(false);
  const configLists = useConfigListsStore();

  const sections = computed(() => configLists.items('playbookSections'));
  const total = computed(() => sections.value.length);
  const filled = computed(
    () => sections.value.filter((s) => Boolean(props.modelValue[s.id]?.trim())).length,
  );
  const summary = computed(() => {
    if (!total.value) return 'No playbook sections set up yet';
    if (!filled.value)
      return props.editable ? 'Not started · add how to approach them' : 'Not started';
    return `${filled.value} of ${total.value} sections filled`;
  });

  const close = (): void => {
    open.value = false;
    dirty.value = false;
  };

  const save = (value: Record<string, string>): void => {
    emit('save', value);
    close();
  };
</script>
