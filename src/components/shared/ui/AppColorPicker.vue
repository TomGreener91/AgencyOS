<template>
  <fieldset>
    <legend class="label-base">{{ label }}</legend>
    <div role="radiogroup" :aria-label="label" class="flex flex-wrap gap-2">
      <button
        v-for="color in COLORS"
        :key="color"
        type="button"
        role="radio"
        :aria-checked="modelValue === color"
        :aria-label="color"
        :title="color"
        class="group focus-visible:ring-primary flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
        :class="[
          UI_COLOR_MAP[color].bg,
          UI_COLOR_MAP[color].text,
          modelValue === color ? 'border-current' : 'border-transparent',
        ]"
        @click="emit('update:modelValue', modelValue === color ? undefined : color)"
      >
        <span class="motion-icon-pop h-4 w-4 rounded-full bg-current" aria-hidden="true" />
      </button>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
  import { UI_COLOR_MAP, type UiColor } from '@/components/shared/ui/uiColors';

  withDefaults(
    defineProps<{
      modelValue?: UiColor;
      label?: string;
    }>(),
    {
      modelValue: undefined,
      label: 'Colour',
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: UiColor | undefined];
  }>();

  const COLORS = Object.keys(UI_COLOR_MAP) as UiColor[];
</script>
