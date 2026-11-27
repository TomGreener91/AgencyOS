<template>
  <div class="space-y-3">
    <p v-if="modelValue.length === 0" class="muted">No links yet.</p>
    <ul v-else class="space-y-2">
      <li
        v-for="link in modelValue"
        :key="link.id"
        class="group motion-lift flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
      >
        <Link2 class="motion-icon-wiggle h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <a
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          class="min-w-0 flex-1 truncate font-medium text-blue-700 hover:underline"
        >
          {{ link.label || link.url }}
        </a>
        <button
          v-if="editable"
          type="button"
          class="btn-ghost p-1.5"
          :aria-label="`Remove link ${link.label || link.url}`"
          @click="remove(link.id)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <form v-if="editable" class="grid gap-2 sm:grid-cols-[1fr_2fr_auto]" @submit.prevent="add">
      <input
        v-model="label"
        type="text"
        class="input-base"
        placeholder="Label"
        aria-label="Link label"
      />
      <input
        v-model="url"
        type="url"
        class="input-base"
        placeholder="https://…"
        aria-label="Link URL"
      />
      <button type="submit" class="btn-secondary">
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add link</span>
      </button>
      <p v-if="error" role="alert" class="text-sm font-medium text-red-700 sm:col-span-3">
        {{ error }}
      </p>
    </form>
  </div>
</template>

<script setup lang="ts">
  import { Link2, Plus, Trash2 } from 'lucide-vue-next';
  import { ref } from 'vue';
  import type { ResourceLink } from '@/types';
  import { createEntityId } from '@/utils/id';

  const props = defineProps<{ modelValue: ResourceLink[]; editable: boolean }>();
  const emit = defineEmits<{ 'update:modelValue': [value: ResourceLink[]] }>();

  const label = ref('');
  const url = ref('');
  const error = ref<string | null>(null);

  const isHttpUrl = (value: string): boolean => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const add = (): void => {
    const trimmed = url.value.trim();
    if (!isHttpUrl(trimmed)) {
      error.value = 'Enter a full link starting with http:// or https://.';
      return;
    }
    error.value = null;
    emit('update:modelValue', [
      ...props.modelValue,
      { id: createEntityId('lnk'), label: label.value.trim(), url: trimmed },
    ]);
    label.value = '';
    url.value = '';
  };

  const remove = (id: string): void =>
    emit(
      'update:modelValue',
      props.modelValue.filter((link) => link.id !== id),
    );
</script>
