<template>
  <div>
    <div role="tablist" :aria-label="label" class="flex flex-wrap gap-1 border-b border-slate-200">
      <button
        v-for="tab in tabs"
        :id="tabId(tab.id)"
        :key="tab.id"
        :ref="(el) => setRef(tab.id, el)"
        type="button"
        role="tab"
        :aria-selected="modelValue === tab.id"
        :aria-controls="panelId(tab.id)"
        :tabindex="modelValue === tab.id ? 0 : -1"
        class="focus-visible:ring-primary border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
        :class="
          modelValue === tab.id
            ? 'border-primary text-primary'
            : 'border-transparent text-slate-600 hover:text-slate-900'
        "
        @click="emit('update:modelValue', tab.id)"
        @keydown="onKeydown"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      v-for="tab in tabs"
      v-show="modelValue === tab.id"
      :id="panelId(tab.id)"
      :key="tab.id"
      role="tabpanel"
      :aria-labelledby="tabId(tab.id)"
      tabindex="0"
      class="pt-4 focus-visible:outline-none"
    >
      <slot :name="tab.id" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useId, type ComponentPublicInstance } from 'vue';

  const props = defineProps<{
    modelValue: string;
    tabs: { id: string; label: string }[];
    label: string;
  }>();
  const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

  const baseId = useId();
  const refs = new Map<string, HTMLButtonElement>();

  const tabId = (id: string): string => `${baseId}-tab-${id}`;
  const panelId = (id: string): string => `${baseId}-panel-${id}`;

  const setRef = (id: string, el: Element | ComponentPublicInstance | null): void => {
    if (el instanceof HTMLButtonElement) refs.set(id, el);
    else refs.delete(id);
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const rtl = document.dir === 'rtl';
    const step = (event.key === 'ArrowRight') !== rtl ? 1 : -1;
    const index = props.tabs.findIndex((t) => t.id === props.modelValue);
    const next = props.tabs[(index + step + props.tabs.length) % props.tabs.length];
    emit('update:modelValue', next.id);
    refs.get(next.id)?.focus();
  };
</script>
