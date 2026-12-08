<template>
  <div v-if="chips.length" ref="root" class="relative inline-flex">
    <ul class="inline-flex flex-wrap items-center gap-1" aria-label="Tags">
      <li
        v-for="chip in shown"
        :key="chip.id"
        class="group flex items-center justify-center"
        :class="[
          chipClass,
          UI_COLOR_MAP[chip.color ?? 'gray'].bg,
          UI_COLOR_MAP[chip.color ?? 'gray'].text,
        ]"
        :title="chip.title"
        tabindex="0"
      >
        <span v-if="chip.code" class="leading-none font-bold" :class="codeClass" aria-hidden="true">
          {{ chip.code }}
        </span>
        <component
          :is="getIcon(chip.icon)"
          v-else
          class="motion-icon-pop"
          :class="iconClass"
          aria-hidden="true"
        />
        <span class="sr-only">{{ chip.title }}</span>
      </li>
      <li v-if="hiddenCount > 0">
        <button
          type="button"
          class="focus-visible:ring-primary flex items-center justify-center bg-white font-semibold text-slate-600 ring-1 ring-slate-200 ring-inset hover:bg-slate-50 focus-visible:ring-2 focus-visible:outline-none"
          :class="[chipClass, codeClass]"
          :title="`+${hiddenCount} more (click to view all)`"
          :aria-expanded="open"
          :aria-controls="panelId"
          @click.stop="open = !open"
          @keydown.enter.stop
          @keydown.space.stop
        >
          +{{ hiddenCount }}
        </button>
      </li>
    </ul>

    <div
      v-if="open"
      :id="panelId"
      class="absolute end-0 top-full z-30 mt-1.5 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
      role="dialog"
      :aria-label="`Assigned (${chips.length})`"
      @click.stop
      @keydown.enter.stop
      @keydown.space.stop
    >
      <p class="px-1.5 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        Assigned ({{ chips.length }})
      </p>
      <ul class="space-y-0.5">
        <li
          v-for="chip in chips"
          :key="chip.id"
          class="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm text-slate-700"
          :title="chip.title"
        >
          <span
            class="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md px-0.5"
            :class="[
              UI_COLOR_MAP[chip.color ?? 'gray'].bg,
              UI_COLOR_MAP[chip.color ?? 'gray'].text,
            ]"
            aria-hidden="true"
          >
            <span v-if="chip.code" class="text-[9px] leading-none font-bold">{{ chip.code }}</span>
            <component :is="getIcon(chip.icon)" v-else class="h-3 w-3" />
          </span>
          <span class="truncate">{{ chip.name }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useTagContext } from '@/composables/useTagContext';
  import { getIcon } from '@/constants/icons';
  import type { ConfigItem } from '@/types/config';
  import { type CardChip, itemShortCode, tagHoverText, visibleTagIds } from '@/utils/tags';

  const props = withDefaults(
    defineProps<{
      tagIds: string[];
      size?: 'sm' | 'md';
      shape?: 'round' | 'square';
      /** Show at most this many chips; the rest collapse into a "+N" button that lists every one. */
      max?: number;
      /** Extra chips shown after the tags, e.g. custom-field answers marked "Show on cards". */
      extra?: CardChip[];
      /** Tag id -> name of the unit it is inherited from, shown in the hover text. */
      inheritedFrom?: Record<string, string>;
    }>(),
    { size: 'sm', shape: 'round', max: undefined, extra: () => [], inheritedFrom: undefined },
  );

  const ctx = useTagContext();
  const root = ref<HTMLElement | null>(null);
  const open = ref(false);
  const panelId = `tag-panel-${useId()}`;

  const tagChips = computed<CardChip[]>(() =>
    visibleTagIds(props.tagIds, ctx.value)
      .map((id) => ctx.value.tags.get(id))
      .filter((tag): tag is ConfigItem => Boolean(tag && !tag.archived))
      .map((tag) => ({
        id: tag.id,
        name: tag.name,
        title: tagHoverText(tag, props.inheritedFrom?.[tag.id]),
        color: tag.color,
        icon: tag.icon,
        code: itemShortCode(tag),
      })),
  );
  const chips = computed(() => [...tagChips.value, ...props.extra]);

  const shownCount = computed(() =>
    props.max !== undefined && chips.value.length > props.max
      ? Math.max(0, props.max - 1)
      : chips.value.length,
  );
  const shown = computed(() => chips.value.slice(0, shownCount.value));
  const hiddenCount = computed(() => chips.value.length - shownCount.value);

  const chipClass = computed(() => [
    props.size === 'md' ? 'h-7 min-w-7 px-1' : 'h-5 min-w-5 px-0.5',
    props.shape === 'square' ? 'rounded-md ring-1 ring-black/5 ring-inset' : 'rounded-full',
  ]);
  const iconClass = computed(() => (props.size === 'md' ? 'h-4 w-4' : 'h-3 w-3'));
  const codeClass = computed(() => (props.size === 'md' ? 'text-[11px]' : 'text-[9px]'));

  const closeOnOutside = (event: PointerEvent): void => {
    if (root.value && !root.value.contains(event.target as Node)) open.value = false;
  };
  const closeOnEscape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') open.value = false;
  };
  const detach = (): void => {
    document.removeEventListener('pointerdown', closeOnOutside);
    document.removeEventListener('keydown', closeOnEscape);
  };

  watch(open, (isOpen) => {
    if (!isOpen) return detach();
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
  });

  onBeforeUnmount(detach);
</script>
