<template>
  <button
    :type="type"
    :disabled="disabled"
    :class="[VARIANT_CLASSES[variant], size === 'sm' ? '!min-h-[32px] !px-2.5 !py-1 !text-xs' : '']"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
  export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
  export type ButtonSize = 'sm' | 'md';

  withDefaults(
    defineProps<{
      variant?: ButtonVariant;
      size?: ButtonSize;
      type?: 'button' | 'submit' | 'reset';
      disabled?: boolean;
    }>(),
    {
      variant: 'secondary',
      size: 'md',
      type: 'button',
      disabled: false,
    },
  );

  const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    danger: 'btn-danger',
    ghost: 'btn-ghost',
  };
</script>
