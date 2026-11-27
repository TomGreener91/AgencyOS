<template>
  <fieldset>
    <legend class="label-base">{{ label }}</legend>
    <input
      v-model="query"
      type="search"
      class="input-base mb-2"
      placeholder="Search icons..."
      :aria-label="`Search ${label.toLowerCase()}`"
    />
    <div
      role="radiogroup"
      :aria-label="label"
      class="grid max-h-48 grid-cols-6 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-8"
    >
      <button
        v-for="key in filteredKeys"
        :key="key"
        type="button"
        role="radio"
        :aria-checked="modelValue === key"
        :aria-label="key"
        :title="key"
        class="group focus-visible:ring-primary flex h-9 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:outline-none"
        :class="
          modelValue === key
            ? 'border-primary bg-blue-50 text-blue-700'
            : 'border-transparent text-slate-600 hover:bg-slate-100'
        "
        @click="emit('update:modelValue', modelValue === key ? undefined : key)"
      >
        <component :is="ICONS[key]" class="motion-icon-pop h-4 w-4" aria-hidden="true" />
      </button>
      <p v-if="filteredKeys.length === 0" class="col-span-full p-2 text-sm text-slate-600">
        No icons match.
      </p>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { ICON_KEYS, ICONS, type IconKey } from '@/constants/icons';

  withDefaults(
    defineProps<{
      modelValue?: IconKey;
      label?: string;
    }>(),
    {
      modelValue: undefined,
      label: 'Icon',
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: IconKey | undefined];
  }>();

  const query = ref('');

  const filteredKeys = computed(() => {
    const q = query.value.trim().toLowerCase();
    return q ? ICON_KEYS.filter((key) => key.includes(q)) : ICON_KEYS;
  });
</script>
