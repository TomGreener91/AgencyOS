<template>
  <li>
    <div
      class="group motion-lift flex items-center gap-2 rounded-xl border border-transparent px-2 py-2 hover:border-slate-200 hover:bg-white"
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
        :is="getIcon(unitType?.icon ?? 'building')"
        class="motion-icon-pop h-4 w-4 shrink-0 text-slate-500"
        aria-hidden="true"
      />
      <RouterLink
        :to="{ name: 'client-detail', params: { clientId: unit.id } }"
        class="focus-visible:ring-primary min-w-0 truncate rounded font-semibold text-slate-900 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
      >
        {{ unit.name }}
      </RouterLink>
      <span v-if="unitType" class="hidden text-xs text-slate-500 sm:inline">{{
        unitType.name
      }}</span>
      <AppTagIcons :tag-ids="unit.tagIds ?? []" />
      <AppBadge v-if="unit.archived" variant="neutral">Archived</AppBadge>

      <span class="ms-auto hidden items-center gap-3 text-xs text-slate-600 md:flex">
        <span :title="'People (including sub-units)'">
          <Users class="me-1 inline h-3.5 w-3.5" aria-hidden="true" />{{ count.people }}
          <span class="sr-only">people</span>
        </span>
        <span :title="'Open opportunities'">
          <Target class="me-1 inline h-3.5 w-3.5" aria-hidden="true" />{{ count.openOpportunities }}
          <span class="sr-only">open opportunities</span>
        </span>
        <span class="w-24 text-end">{{ formatRelativeDays(count.lastTouchedAt, now) }}</span>
      </span>

      <span v-if="tree.canEdit.value" class="flex shrink-0 items-center gap-0.5 md:ms-2">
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
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { Client } from '@/types';
  import { formatRelativeDays } from '@/utils/format';

  const props = defineProps<{ unit: Client; depth: number }>();

  const tree = inject(ORGANISATION_TREE_KEY)!;
  const configLists = useConfigListsStore();
  const now = new Date();

  const children = computed(() => tree.childrenOf(props.unit.id));
  const unitType = computed(() =>
    props.unit.unitTypeId
      ? configLists.lookup('organisationUnitTypes').get(props.unit.unitTypeId)
      : undefined,
  );
  const count = computed(
    () => tree.counts.value.get(props.unit.id) ?? { people: 0, openOpportunities: 0 },
  );
</script>
