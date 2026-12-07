<template>
  <div>
    <label :for="controlId" class="block">
      <span v-if="label" class="label-base">{{ label }}</span>
      <span class="relative block">
        <span
          v-if="$slots.leading"
          class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        >
          <slot name="leading" />
        </span>
        <input
          :id="controlId"
          :type="type"
          :value="modelValue ?? ''"
          :placeholder="placeholder"
          :disabled="disabled"
          :required="required"
          :aria-invalid="Boolean(error) || undefined"
          :aria-describedby="error ? errorId : undefined"
          class="input-base"
          :class="[
            $slots.leading ? 'ps-9' : '',
            error ? 'border-red-300 focus:border-red-500 focus:ring-red-500/15' : '',
            inputClass,
          ]"
          @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        />
      </span>
    </label>
    <p v-if="error" :id="errorId" class="mt-1 text-xs font-medium text-red-600">
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue';

  const props = withDefaults(
    defineProps<{
      modelValue?: string | number;
      label?: string;
      type?: string;
      placeholder?: string;
      disabled?: boolean;
      required?: boolean;
      id?: string;
      error?: string;
      inputClass?: string;
    }>(),
    {
      modelValue: '',
      label: undefined,
      type: 'text',
      placeholder: undefined,
      disabled: false,
      required: false,
      id: undefined,
      error: undefined,
      inputClass: undefined,
    },
  );

  const emit = defineEmits<{
    'update:modelValue': [value: string];
  }>();

  const generatedId = useId();
  const errorId = useId();
  const controlId = computed(() => props.id ?? generatedId);
</script>
