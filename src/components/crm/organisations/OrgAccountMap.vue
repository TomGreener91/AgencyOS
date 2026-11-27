<template>
  <div class="overflow-x-auto pb-2">
    <div class="flex min-w-full gap-3">
      <section
        v-for="column in columns"
        :key="column.id"
        class="w-64 shrink-0 rounded-2xl bg-slate-50 p-3"
        :aria-label="column.title"
      >
        <header class="mb-2 flex items-center justify-between gap-2">
          <RouterLink
            v-if="column.unitId"
            :to="{ name: 'client-detail', params: { clientId: column.unitId } }"
            class="crumb-link truncate text-sm font-bold text-slate-800"
          >
            {{ column.title }}
          </RouterLink>
          <span v-else class="truncate text-sm font-bold text-slate-800">{{ column.title }}</span>
          <span class="text-xs text-slate-500">{{ column.people.length }}</span>
        </header>
        <p v-if="column.people.length === 0" class="muted text-xs">No contacts yet.</p>
        <div v-else class="space-y-2">
          <PersonCard v-for="person in column.people" :key="person.id" :person="person" />
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import PersonCard from '@/components/crm/organisations/PersonCard.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Stakeholder } from '@/types';
  import { descendantIdsOf } from '@/utils/orgTree';

  const props = defineProps<{ unitId: string }>();

  const { orgIndex, stakeholders } = storeToRefs(useCrmStore());

  const byName = (a: Stakeholder, b: Stakeholder): number =>
    Number(b.isMainContact) - Number(a.isMainContact) || a.fullName.localeCompare(b.fullName);

  const columns = computed(() => {
    const index = orgIndex.value;
    const unit = index.byId.get(props.unitId);
    const active = stakeholders.value.filter((s) => !s.archived);
    const direct = {
      id: 'self',
      unitId: undefined as string | undefined,
      title: `Directly in ${unit?.name ?? 'this unit'}`,
      people: active.filter((s) => s.clientId === props.unitId).sort(byName),
    };
    const children = (index.children.get(props.unitId) ?? [])
      .filter((child) => !child.archived)
      .map((child) => {
        const subtree = descendantIdsOf(child.id, index);
        return {
          id: child.id,
          unitId: child.id,
          title: child.name,
          people: active.filter((s) => subtree.has(s.clientId)).sort(byName),
        };
      });
    return [direct, ...children];
  });
</script>
