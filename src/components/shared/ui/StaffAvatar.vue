<template>
  <span
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    :title="label"
  >
    <img
      v-if="photoUrl && photoUrl !== failedUrl"
      :src="photoUrl"
      alt=""
      class="h-full w-full object-cover"
      @error="failedUrl = photoUrl"
    />
    <template v-else>{{ initials }}</template>
  </span>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';

  const props = defineProps<{
    name?: string;
    photoUrl?: string;
    /** Names the avatar for assistive tech and as a tooltip; omit when the name is shown beside it. */
    label?: string;
  }>();

  const failedUrl = ref<string>();

  const initials = computed(
    () =>
      (props.name ?? '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || '?',
  );
</script>
