<template>
  <ul v-if="visible.length" class="inline-flex flex-wrap items-center gap-1" aria-label="Tags">
    <li
      v-for="tag in visible"
      :key="tag.id"
      class="group flex items-center justify-center rounded-full"
      :class="[
        sizeClass,
        UI_COLOR_MAP[tag.color ?? 'gray'].bg,
        UI_COLOR_MAP[tag.color ?? 'gray'].text,
      ]"
      :title="tagHoverText(tag, inheritedFrom?.[tag.id])"
      tabindex="0"
    >
      <component
        :is="getIcon(tag.icon)"
        class="motion-icon-pop"
        :class="iconClass"
        aria-hidden="true"
      />
      <span class="sr-only">{{ tagHoverText(tag, inheritedFrom?.[tag.id]) }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useTagContext } from '@/composables/useTagContext';
  import { getIcon } from '@/constants/icons';
  import type { ConfigItem } from '@/types/config';
  import { tagHoverText, visibleTagIds } from '@/utils/tags';

  const props = withDefaults(
    defineProps<{
      tagIds: string[];
      size?: 'sm' | 'md';
      /** Tag id -> name of the unit it is inherited from, shown in the hover text. */
      inheritedFrom?: Record<string, string>;
    }>(),
    { size: 'sm', inheritedFrom: undefined },
  );

  const ctx = useTagContext();

  const visible = computed<ConfigItem[]>(() =>
    visibleTagIds(props.tagIds, ctx.value)
      .map((id) => ctx.value.tags.get(id))
      .filter((tag): tag is ConfigItem => Boolean(tag && !tag.archived)),
  );

  const sizeClass = computed(() => (props.size === 'md' ? 'h-7 w-7' : 'h-5 w-5'));
  const iconClass = computed(() => (props.size === 'md' ? 'h-4 w-4' : 'h-3 w-3'));
</script>
