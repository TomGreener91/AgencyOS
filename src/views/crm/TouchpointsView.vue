<template>
  <AppPageLayout>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="Every logged touchpoint across people and organisations."
      >
        <template #actions>
          <AppButton v-if="canLog" variant="primary" class="group" @click="touchpointLog.open()">
            <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Log Touchpoint</span>
          </AppButton>
        </template>
      </AppPageHeader>
      <CrmTabs />

      <div class="mt-4 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-2xs">
        <div class="flex flex-col gap-2 md:flex-row md:items-center">
          <label :for="`${id}-q`" class="relative block flex-1">
            <span class="sr-only">Search touchpoints</span>
            <Search
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              :id="`${id}-q`"
              type="text"
              placeholder="Search subject or notes..."
              class="input-base border-0 bg-transparent py-1.5 ps-9 pe-3 shadow-none focus:bg-slate-50 focus:ring-0"
              :value="filters.q ?? ''"
              @input="setFilter('q', ($event.target as HTMLInputElement).value || undefined)"
            />
          </label>
          <AppButton
            variant="secondary"
            size="sm"
            class="group"
            :aria-expanded="panelOpen"
            :aria-controls="`${id}-panel`"
            @click="panelOpen = !panelOpen"
          >
            <SlidersHorizontal class="motion-icon-wiggle h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            <span
              v-if="chips.length"
              class="rounded-full bg-blue-100 px-1.5 text-xs font-bold text-blue-800"
              >{{ chips.length }}</span
            >
          </AppButton>
        </div>
        <AppFilterPanel
          v-if="panelOpen"
          :id="`${id}-panel`"
          class="mt-3 grid grid-cols-2 gap-x-2 gap-y-3 border-t border-slate-100 pt-3 md:grid-cols-3 md:gap-x-3"
          :can-clear="chips.length > 0"
          @clear="clearAll"
        >
          <div class="space-y-1">
            <OrgUnitPicker
              :model-value="filters.scope"
              label="Within organisation"
              placeholder="Any organisation"
              @update:model-value="(v) => setFilter('scope', v)"
            />
            <label
              v-if="filters.scope"
              :for="`${id}-sub`"
              class="flex items-center gap-2 text-xs text-slate-600"
            >
              <input
                :id="`${id}-sub`"
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-slate-300"
                :checked="filters.subUnits !== false"
                @change="setFilter('subUnits', ($event.target as HTMLInputElement).checked)"
              />
              Include sub-units
            </label>
          </div>
          <AppSearchableSelect
            label="Type"
            :options="options.touchpointTypes"
            :model-value="filters.typeIds ?? []"
            placeholder="Any type"
            @update:model-value="(v) => setFilter('typeIds', v)"
          />
          <AppSearchableSelect
            label="Our team"
            :options="options.staff"
            :model-value="filters.staffIds ?? []"
            placeholder="Anyone"
            @update:model-value="(v) => setFilter('staffIds', v)"
          />
          <AppSearchableSelect
            label="With"
            :options="peopleOptions"
            :model-value="filters.personIds ?? []"
            placeholder="Anyone"
            @update:model-value="(v) => setFilter('personIds', v)"
          />
          <AppSearchableSelect
            label="Project shown"
            :options="projectOptions"
            :model-value="filters.shownProjectIds ?? []"
            placeholder="Any project"
            @update:model-value="(v) => setFilter('shownProjectIds', v)"
          />
          <label :for="`${id}-from`" class="block">
            <span class="label-base">From</span>
            <input
              :id="`${id}-from`"
              type="date"
              class="input-base"
              :value="filters.from ?? ''"
              @change="setFilter('from', ($event.target as HTMLInputElement).value || undefined)"
            />
          </label>
          <label :for="`${id}-to`" class="block">
            <span class="label-base">To</span>
            <input
              :id="`${id}-to`"
              type="date"
              class="input-base"
              :value="filters.to ?? ''"
              @change="setFilter('to', ($event.target as HTMLInputElement).value || undefined)"
            />
          </label>
          <label :for="`${id}-open`" class="flex items-center gap-2 text-sm text-slate-700">
            <input
              :id="`${id}-open`"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300"
              :checked="Boolean(filters.openActions)"
              @change="
                setFilter('openActions', ($event.target as HTMLInputElement).checked || undefined)
              "
            />
            Only with open actions
          </label>
        </AppFilterPanel>
      </div>
    </template>

    <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading touchpoints..." />
    <template v-else>
      <div :id="listId" class="flex scroll-mt-4 flex-wrap items-center justify-between gap-3">
        <p v-if="page.total !== undefined" class="text-sm font-medium text-slate-600">
          {{ page.total }} touchpoint{{ page.total === 1 ? '' : 's' }}
        </p>
      </div>
      <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
      <p v-if="truncated" role="status" class="text-sm text-amber-800">
        Showing the newest matches only. Narrow the dates or filters to see older ones.
      </p>
      <AppCard no-padding class="overflow-hidden">
        <p
          v-if="page.items.length === 0"
          class="p-8 text-center text-sm"
          :class="error && !loading ? 'font-medium text-red-700' : 'text-slate-600'"
          :role="error && !loading ? 'alert' : undefined"
        >
          {{ loading ? 'Loading touchpoints...' : (error ?? 'No touchpoints found.') }}
        </p>
        <ul v-else class="divide-y divide-slate-100">
          <TouchpointListItem
            v-for="eng in page.items"
            :key="eng.id"
            :touchpoint="eng"
            :actions="actionsOf(eng.id)"
            :can-edit="canLog"
          />
        </ul>
      </AppCard>
      <AppPagination
        :cursor="page"
        noun="touchpoints"
        :anchor-id="listId"
        @prev="prev"
        @next="next"
      />
    </template>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { MessageSquarePlus, Search, SlidersHorizontal } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import TouchpointListItem from '@/components/crm/touchpoints/TouchpointListItem.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppFilterPanel from '@/components/shared/ui/AppFilterPanel.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useTouchpointActions } from '@/composables/useTouchpointActions';
  import { useTouchpointList } from '@/composables/useTouchpointList';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { pathOf } from '@/utils/orgTree';

  const id = useId();
  const crmStore = useCrmStore();
  const { orgIndex, people, projects } = storeToRefs(crmStore);
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const options = useCrmFilterOptions('touchpoint');
  const {
    filters,
    setFilter,
    clearAll,
    page,
    truncated,
    loading,
    error,
    next,
    prev,
    chips,
    removeChip,
  } = useTouchpointList();
  const { actionsOf } = useTouchpointActions(computed(() => page.value.items.map((e) => e.id)));
  const listId = `${id}-list`;
  const panelOpen = ref(false);

  const canLog = computed(
    () =>
      authStore.hasAccess('touchpoints', 'create') || authStore.hasAccess('touchpoints', 'edit'),
  );
  const projectOptions = computed(() =>
    projects.value
      .map((p) => ({ id: p.id, label: p.name, subLabel: pathOf(p.organisationId, orgIndex.value) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  const peopleOptions = computed(() =>
    people.value
      .filter((s) => !s.archived)
      .map((s) => ({
        id: s.id,
        label: s.fullName,
        subLabel: pathOf(s.organisationId, orgIndex.value),
      })),
  );
</script>
