<template>
  <div>
    <p v-if="!axes" class="py-6 text-center text-sm text-slate-500 italic">
      No influence map configured — choose its axes in Admin › Scoring.
    </p>
    <template v-else>
      <div class="relative mx-auto aspect-square w-full max-w-md">
        <svg
          viewBox="-8 -4 112 112"
          class="h-full w-full"
          role="img"
          :aria-label="`Influence map: ${axes.y} against ${axes.x}`"
        >
          <rect x="0" y="0" width="100" height="100" class="fill-slate-50" rx="2" />
          <line
            x1="50"
            y1="0"
            x2="50"
            y2="100"
            class="stroke-slate-300"
            stroke-width="0.3"
            stroke-dasharray="1 1"
          />
          <line
            x1="0"
            y1="50"
            x2="100"
            y2="50"
            class="stroke-slate-300"
            stroke-width="0.3"
            stroke-dasharray="1 1"
          />
          <text x="2" y="5" class="fill-slate-500" font-size="3.2">{{ quadrants[0] }}</text>
          <text x="98" y="5" class="fill-slate-500" font-size="3.2" text-anchor="end">
            {{ quadrants[1] }}
          </text>
          <text x="2" y="97" class="fill-slate-500" font-size="3.2">{{ quadrants[2] }}</text>
          <text x="98" y="97" class="fill-slate-500" font-size="3.2" text-anchor="end">
            {{ quadrants[3] }}
          </text>
          <text x="50" y="106" class="fill-slate-600" font-size="3.4" text-anchor="middle">
            {{ axes.x }} →
          </text>
          <text
            x="-4"
            y="50"
            class="fill-slate-600"
            font-size="3.4"
            text-anchor="middle"
            transform="rotate(-90 -4 50)"
          >
            {{ axes.y }} →
          </text>
          <g
            v-for="point in points"
            :key="point.stakeholderId"
            class="cursor-pointer focus:outline-none"
            role="link"
            tabindex="0"
            :aria-label="describe(point)"
            @click="open(point.stakeholderId)"
            @keydown.enter="open(point.stakeholderId)"
            @mouseenter="hovered = point"
            @mouseleave="hovered = null"
            @focus="hovered = point"
            @blur="hovered = null"
          >
            <circle :cx="point.x * 100" :cy="100 - point.y * 100" r="4" fill="transparent" />
            <circle
              :cx="point.x * 100"
              :cy="100 - point.y * 100"
              :r="hovered?.stakeholderId === point.stakeholderId ? 2.4 : 1.8"
              :fill="colorOf(point.tierId)"
              :fill-opacity="point.opacity"
              stroke="#ffffff"
              stroke-width="0.5"
              class="transition-[r] duration-150 motion-reduce:transition-none"
            />
          </g>
        </svg>
        <div
          v-if="hovered"
          class="pointer-events-none absolute z-10 max-w-48 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          :style="{
            left: `${((hovered.x * 100 + 8) / 112) * 100}%`,
            top: `${((100 - hovered.y * 100 + 4) / 112) * 100 - 2}%`,
          }"
        >
          <p class="font-bold text-slate-900">{{ nameOf(hovered.stakeholderId) }}</p>
          <p class="text-slate-600">
            {{ tierName(hovered.tierId) }} · last touched {{ lastTouched(hovered.stakeholderId) }}
          </p>
        </div>
      </div>
      <ul
        class="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600"
        aria-label="Legend"
      >
        <li v-for="tier in tiers" :key="tier.id" class="flex items-center gap-1.5">
          <span
            class="h-2.5 w-2.5 rounded-full"
            :style="{ backgroundColor: UI_COLOR_HEX[tier.color] }"
            aria-hidden="true"
          />
          {{ tier.name }}
        </li>
        <li class="flex items-center gap-1.5">
          <span class="h-2.5 w-2.5 rounded-full bg-slate-500 opacity-30" aria-hidden="true" />
          Faded = not contacted recently
        </li>
      </ul>
      <p class="mt-1 text-center text-xs text-slate-500">
        {{ points.length }} scored {{ points.length === 1 ? 'person' : 'people' }} shown; unscored
        people are not plotted.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { UI_COLOR_HEX } from '@/components/shared/ui/uiColors';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import type { ScoreTier } from '@/types';
  import { formatRelativeDays } from '@/utils/format';

  type MapPoint = { stakeholderId: string; x: number; y: number; tierId?: string; opacity: number };

  defineProps<{ points: MapPoint[] }>();

  const router = useRouter();
  const { stakeholderLookup } = storeToRefs(useCrmStore());
  const { scoringModel } = storeToRefs(useSettingsStore());
  const hovered = ref<MapPoint | null>(null);
  const now = new Date();

  const axes = computed(() => {
    const model = scoringModel.value;
    if (!model?.map) return null;
    const name = (id: string) => model.dimensions.find((d) => d.id === id)?.name ?? '';
    return { x: name(model.map.xDimensionId), y: name(model.map.yDimensionId) };
  });
  const quadrants = computed(() => scoringModel.value?.map?.quadrantLabels ?? ['', '', '', '']);
  const tiers = computed<ScoreTier[]>(() =>
    (scoringModel.value?.dimensions ?? []).flatMap((d) =>
      d.kind === 'composite' && !d.archived ? d.tiers : [],
    ),
  );

  const colorOf = (tierId?: string): string => {
    const tier = tiers.value.find((t) => t.id === tierId);
    return tier ? UI_COLOR_HEX[tier.color] : UI_COLOR_HEX.gray;
  };
  const tierName = (tierId?: string): string =>
    tiers.value.find((t) => t.id === tierId)?.name ?? 'No tier';
  const nameOf = (id: string): string => stakeholderLookup.value.get(id)?.fullName ?? 'Unknown';
  const lastTouched = (id: string): string =>
    formatRelativeDays(stakeholderLookup.value.get(id)?.lastTouchpointAt, now).toLowerCase();
  const describe = (point: MapPoint): string =>
    `${nameOf(point.stakeholderId)}, ${tierName(point.tierId)}`;
  const open = (id: string): void => {
    void router.push({ name: 'crm-person', params: { stakeholderId: id } });
  };
</script>
