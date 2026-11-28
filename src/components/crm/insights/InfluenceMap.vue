<template>
  <div>
    <div class="relative mx-auto aspect-square w-full max-w-md">
      <svg
        viewBox="-8 -4 112 112"
        class="h-full w-full"
        role="img"
        aria-label="Influence map: level of relationship against level of importance"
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
        <text x="2" y="5" class="fill-slate-500" font-size="3.2">{{ INFLUENCE_QUADRANTS[0] }}</text>
        <text x="98" y="5" class="fill-slate-500" font-size="3.2" text-anchor="end">
          {{ INFLUENCE_QUADRANTS[1] }}
        </text>
        <text x="2" y="97" class="fill-slate-500" font-size="3.2">
          {{ INFLUENCE_QUADRANTS[2] }}
        </text>
        <text x="98" y="97" class="fill-slate-500" font-size="3.2" text-anchor="end">
          {{ INFLUENCE_QUADRANTS[3] }}
        </text>
        <text x="50" y="106" class="fill-slate-600" font-size="3.4" text-anchor="middle">
          Level of importance →
        </text>
        <text
          x="-4"
          y="50"
          class="fill-slate-600"
          font-size="3.4"
          text-anchor="middle"
          transform="rotate(-90 -4 50)"
        >
          Level of relationship →
        </text>
        <g
          v-for="point in placed"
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
          <circle :cx="point.cx" :cy="point.cy" r="3.5" fill="transparent" />
          <circle
            :cx="point.cx"
            :cy="point.cy"
            :r="hovered?.stakeholderId === point.stakeholderId ? 2.4 : 1.8"
            :fill="DOT_COLOR"
            :fill-opacity="point.opacity"
            stroke="#ffffff"
            stroke-width="0.5"
            class="transition-[r] duration-150 motion-reduce:transition-none"
          />
        </g>
      </svg>
      <div
        v-if="hovered"
        class="pointer-events-none absolute z-10 max-w-52 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
        :style="{
          left: `${((hovered.cx + 8) / 112) * 100}%`,
          top: `${((hovered.cy + 4) / 112) * 100 - 2}%`,
        }"
      >
        <p class="font-bold text-slate-900">{{ nameOf(hovered.stakeholderId) }}</p>
        <p class="text-slate-600">
          Importance {{ importanceLabel(levelOf(hovered.x)) }} · Relationship
          {{ relationshipLabel(levelOf(hovered.y)) }}
        </p>
        <p class="text-slate-500">Last touched {{ lastTouched(hovered.stakeholderId) }}</p>
      </div>
    </div>
    <ul
      class="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600"
      aria-label="Legend"
    >
      <li class="flex items-center gap-1.5">
        <span
          class="h-2.5 w-2.5 rounded-full"
          :style="{ backgroundColor: DOT_COLOR }"
          aria-hidden="true"
        />
        A person
      </li>
      <li class="flex items-center gap-1.5">
        <span
          class="h-2.5 w-2.5 rounded-full opacity-30"
          :style="{ backgroundColor: DOT_COLOR }"
          aria-hidden="true"
        />
        Faded = not contacted recently
      </li>
    </ul>
    <p class="mt-1 text-center text-xs text-slate-500">
      {{ points.length }} rated {{ points.length === 1 ? 'person' : 'people' }} shown; people
      sharing the same levels are fanned out around that point.
    </p>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { INFLUENCE_QUADRANTS } from '@/config/defaults';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { formatRelativeDays } from '@/utils/format';

  type MapPoint = { stakeholderId: string; x: number; y: number; opacity: number };
  type PlacedPoint = MapPoint & { cx: number; cy: number };

  const props = defineProps<{ points: MapPoint[] }>();

  const DOT_COLOR = '#4f46e5';
  const router = useRouter();
  const { stakeholderLookup } = storeToRefs(useCrmStore());
  const { relationshipLabel, importanceLabel } = useStakeholderLabels();
  const hovered = ref<PlacedPoint | null>(null);
  const now = new Date();

  // Levels are whole numbers, so many people share a spot: fan each group out on a small spiral.
  const placed = computed<PlacedPoint[]>(() => {
    const seen = new Map<string, number>();
    return props.points.map((p) => {
      const key = `${p.x}:${p.y}`;
      const k = seen.get(key) ?? 0;
      seen.set(key, k + 1);
      const radius = k === 0 ? 0 : 2.2 * Math.sqrt(k);
      const angle = k * 2.4;
      return {
        ...p,
        cx: Math.min(98, Math.max(2, p.x * 100 + radius * Math.cos(angle))),
        cy: Math.min(98, Math.max(2, 100 - p.y * 100 + radius * Math.sin(angle))),
      };
    });
  });

  const levelOf = (ratio: number): number => Math.round(ratio * 5);
  const nameOf = (id: string): string => stakeholderLookup.value.get(id)?.fullName ?? 'Unknown';
  const lastTouched = (id: string): string =>
    formatRelativeDays(stakeholderLookup.value.get(id)?.lastTouchpointAt, now).toLowerCase();
  const describe = (p: MapPoint): string =>
    `${nameOf(p.stakeholderId)}: importance ${importanceLabel(levelOf(p.x))}, relationship ${relationshipLabel(levelOf(p.y))}`;
  const open = (id: string): void => {
    void router.push({ name: 'crm-person', params: { stakeholderId: id } });
  };
</script>
