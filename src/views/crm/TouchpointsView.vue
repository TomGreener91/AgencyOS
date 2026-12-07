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
        <CrmFilterChips :chips="chips" @remove="removeChip" @clear="clearAll" />
      </div>
      <p v-if="truncated" role="status" class="text-sm text-amber-800">
        Showing the newest matches only. Narrow the dates or filters to see older ones.
      </p>
      <AppCard no-padding class="overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-start text-sm">
            <thead
              class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
            >
              <tr>
                <th scope="col" class="w-32 px-6 py-4 text-start">Date</th>
                <th scope="col" class="w-48 px-6 py-4 text-start">Organisation</th>
                <th scope="col" class="w-32 px-6 py-4 text-start">Type</th>
                <th scope="col" class="px-6 py-4 text-start">Subject / Notes</th>
                <th scope="col" class="w-48 px-6 py-4 text-start">With</th>
                <th scope="col" class="w-40 px-6 py-4 text-start">Internal Team</th>
                <th scope="col" class="w-28 px-6 py-4 text-end">
                  <span class="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="page.items.length === 0">
                <td
                  colspan="7"
                  class="p-8 text-center text-sm"
                  :class="error && !loading ? 'font-medium text-red-700' : 'text-slate-600'"
                  :role="error && !loading ? 'alert' : undefined"
                >
                  {{ loading ? 'Loading touchpoints...' : (error ?? 'No touchpoints found.') }}
                </td>
              </tr>
              <tr
                v-for="eng in page.items"
                :key="eng.id"
                class="group cursor-pointer hover:bg-slate-50"
                @click="touchpointLog.openView(eng.id)"
              >
                <td class="px-6 py-4 align-top whitespace-nowrap text-slate-700">
                  <div class="flex items-center gap-1.5">
                    <Calendar class="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>{{ formatDate(eng.date) }}</span>
                  </div>
                </td>
                <td class="px-6 py-4 align-top font-bold text-slate-900">
                  <RouterLink
                    v-if="eng.organisationId"
                    :to="{
                      name: 'organisation-detail',
                      params: { organisationId: eng.organisationId },
                    }"
                    class="crumb-link"
                    :title="pathOf(eng.organisationId, orgIndex)"
                    @click.stop
                  >
                    {{ orgIndex.byId.get(eng.organisationId)?.name ?? 'Unknown' }}
                  </RouterLink>
                </td>
                <td class="px-6 py-4 align-top">
                  <AppBadge variant="neutral">{{ typeName(eng.typeId) }}</AppBadge>
                </td>
                <td class="px-6 py-4 align-top">
                  <button
                    type="button"
                    class="crumb-link text-start font-bold text-slate-900"
                    @click.stop="touchpointLog.openView(eng.id)"
                  >
                    {{ eng.subject }}
                  </button>
                  <p class="mt-1 line-clamp-2 text-xs text-slate-600">{{ eng.notes }}</p>
                  <div class="mt-2" @click.stop>
                    <TouchpointActions :actions="actionsOf(eng.id)" :can-complete="canLog" />
                  </div>
                </td>
                <td class="px-6 py-4 align-top text-xs text-slate-700">
                  <template v-for="(person, i) in eng.personIds ?? []" :key="person">
                    <RouterLink
                      :to="{ name: 'crm-person', params: { personId: person } }"
                      class="crumb-link font-medium"
                      @click.stop
                      >{{ personLookup.get(person)?.fullName ?? 'Unknown' }}</RouterLink><span
                      v-if="
                        i < (eng.personIds?.length ?? 0) - 1 || eng.externalAttendeeNames.length
                      "
                      >,
                    </span>
                  </template>
                  <span>{{ eng.externalAttendeeNames.join(', ') }}</span>
                </td>
                <td class="px-6 py-4 align-top">
                  <div class="flex -space-x-2 overflow-hidden">
                    <span
                      v-for="member in eng.internalAttendeeIds"
                      :key="member"
                      :title="staffName(member)"
                      class="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
                    >
                      {{ (staffName(member) ?? '?').slice(0, 1).toUpperCase() }}
                    </span>
                  </div>
                </td>
                <td class="px-6 py-4 text-end align-top">
                  <div class="flex items-center justify-end gap-1">
                    <AppButton
                      variant="ghost"
                      size="sm"
                      :aria-label="`Open ${eng.subject}`"
                      @click.stop="touchpointLog.openView(eng.id)"
                    >
                      <Eye class="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Open</span>
                    </AppButton>
                    <button
                      v-if="canLog"
                      type="button"
                      class="btn-ghost min-h-[32px] p-1.5"
                      :aria-label="`Edit ${eng.subject}`"
                      title="Edit touchpoint"
                      @click.stop="touchpointLog.openEdit(eng.id)"
                    >
                      <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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
  import {
    Calendar,
    Edit2,
    Eye,
    MessageSquarePlus,
    Search,
    SlidersHorizontal,
  } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmFilterChips from '@/components/crm/CrmFilterChips.vue';
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import TouchpointActions from '@/components/crm/actions/TouchpointActions.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppFilterPanel from '@/components/shared/ui/AppFilterPanel.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useTouchpointActions } from '@/composables/useTouchpointActions';
  import { useTouchpointList } from '@/composables/useTouchpointList';
  import { useAuthStore } from '@/stores/auth.store';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { formatDate } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const id = useId();
  const crmStore = useCrmStore();
  const { orgIndex, personLookup, people, projects } = storeToRefs(crmStore);
  const configLists = useConfigListsStore();
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const options = useCrmFilterOptions('touchpoint');
  const { staffName } = usePersonLabels();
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
  const typeName = (typeId?: string): string =>
    (typeId && configLists.lookup('touchpointTypes').get(typeId)?.name) || 'Touchpoint';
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
