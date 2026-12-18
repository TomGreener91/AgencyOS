<template>
  <li>
    <div
      class="group motion-lift @container flex items-center gap-2 rounded-xl border border-transparent px-2 py-2 hover:border-slate-200 hover:bg-white"
      :class="unit.archived ? 'opacity-60' : ''"
      :style="{ paddingInlineStart: `${depth * 1.25 + 0.5}rem` }"
    >
      <button
        v-if="children.length"
        type="button"
        class="focus-visible:ring-primary rounded-md p-1 text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:outline-none"
        :aria-expanded="tree.isExpanded(unit.id)"
        :aria-label="`${tree.isExpanded(unit.id) ? 'Collapse' : 'Expand'} ${unit.name}`"
        @click="tree.toggle(unit.id)"
      >
        <ChevronRight class="motion-chevron h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      </button>
      <span v-else class="w-6" aria-hidden="true" />

      <component
        :is="getIcon(unit.parentId ? 'building' : 'building-2')"
        class="motion-icon-pop h-4 w-4 shrink-0 text-slate-500"
        aria-hidden="true"
      />
      <RouterLink
        :to="{ name: 'organisation-detail', params: { organisationId: unit.id } }"
        class="focus-visible:ring-primary min-w-0 truncate rounded font-semibold text-slate-900 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
      >
        {{ unit.name }}
      </RouterLink>
      <AppTagIcons class="shrink-0" :tag-ids="unit.tagIds ?? []" :max="3" />
      <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>

      <span class="ms-auto hidden shrink-0 items-center gap-3 text-xs text-slate-600 @xl:flex">
        <span :title="'People (including sub-units)'">
          <Users class="me-1 inline h-3.5 w-3.5" aria-hidden="true" />{{ count.people }}
          <span class="sr-only">people</span>
        </span>
        <span
          v-if="features.isEnabled('crm.organisations.openPipelineCount')"
          :title="'Projects being pursued'"
        >
          <Target class="me-1 inline h-3.5 w-3.5" aria-hidden="true" />{{ count.openPipeline }}
          <span class="sr-only">projects being pursued</span>
        </span>
        <span class="hidden w-24 text-end @2xl:inline">{{
          formatRelativeDays(count.lastTouchedAt, now)
        }}</span>
      </span>

      <span v-if="tree.canEdit.value" class="ms-auto flex shrink-0 items-center gap-0.5 @xl:ms-2">
        <button
          type="button"
          class="btn-ghost p-1.5"
          :aria-label="`Add a unit under ${unit.name}`"
          @click="tree.openCreate(unit.id)"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn-ghost p-1.5"
          :aria-label="`Edit or move ${unit.name}`"
          @click="tree.openEdit(unit)"
        >
          <Edit2 class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn-ghost p-1.5"
          :aria-label="unit.archived ? `Restore ${unit.name}` : `Archive ${unit.name}`"
          @click="tree.requestArchive(unit)"
        >
          <ArchiveRestore v-if="unit.archived" class="h-4 w-4" aria-hidden="true" />
          <Archive v-else class="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </div>

    <ul v-if="children.length && tree.isExpanded(unit.id)" class="space-y-0.5">
      <OrgTreeNode v-for="child in children" :key="child.id" :unit="child" :depth="depth + 1" />
    </ul>
  </li>
</template>

<script setup lang="ts">
  import {
    Archive,
    ArchiveRestore,
    ChevronRight,
    Edit2,
    Plus,
    Target,
    Users,
  } from 'lucide-vue-next';
  import { computed, inject } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import { ORGANISATION_TREE_KEY } from '@/composables/useOrganisationTree';
  import { getIcon } from '@/constants/icons';
  import { useFeaturesStore } from '@/stores/features.store';
  import type { Organisation } from '@/types';
  import { formatRelativeDays } from '@/utils/format';

  const props = defineProps<{ unit: Organisation; depth: number }>();

  const tree = inject(ORGANISATION_TREE_KEY)!;
  const features = useFeaturesStore();
  const now = new Date();

  const children = computed(() => tree.childrenOf(props.unit.id));
  const count = computed(
    () => tree.counts.value.get(props.unit.id) ?? { people: 0, openPipeline: 0 },
  );
</script>
