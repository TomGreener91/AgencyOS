<template>
  <AppLoadingScreen v-if="!person && !crmStore.isLoaded" message="Loading person..." />

  <AppPageLayout v-else-if="!person">
    <div class="card-surface p-8 text-center">
      <p class="mb-4 text-sm font-medium text-slate-600">Person not found.</p>
      <RouterLink :to="{ name: 'crm-people' }" class="btn-secondary inline-flex">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        <span>Back to People</span>
      </RouterLink>
    </div>
  </AppPageLayout>

  <AppPageLayout v-else>
    <template #header>
      <div class="mb-4">
        <RouterLink
          :to="{ name: 'crm-people' }"
          class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          <span>Back to People</span>
        </RouterLink>
      </div>

      <CrmDetailHeader
        :title="person.fullName"
        :subtitle="[person.jobTitle, unitPath].filter(Boolean).join(' • ')"
        avatar-class="bg-purple-50 text-purple-700"
        :last-touched-at="person.lastTouchpointAt ?? ''"
      >
        <template #avatar>
          <span class="text-lg font-bold">{{ initials }}</span>
        </template>
        <template #title-extra>
          <button
            v-if="canEdit"
            type="button"
            class="group focus-visible:ring-primary shrink-0 rounded-full p-1 focus-visible:ring-2 focus-visible:outline-none"
            :aria-pressed="person.isMainContact"
            :aria-label="person.isMainContact ? 'Unmark as main contact' : 'Mark as main contact'"
            :title="person.isMainContact ? 'Main contact' : 'Mark as main contact'"
            @click="toggleMainContact"
          >
            <Star
              class="motion-icon-wiggle h-5 w-5"
              :class="person.isMainContact ? 'fill-amber-400 text-amber-500' : 'text-slate-300'"
              aria-hidden="true"
            />
          </button>
          <Star
            v-else-if="person.isMainContact"
            class="h-5 w-5 shrink-0 fill-amber-400 text-amber-500"
            aria-label="Main contact"
          />
          <AppTagIcons
            class="shrink-0"
            :tag-ids="headerTagIds"
            :inherited-from="inheritedAlertTags"
            size="md"
            :max="5"
          />
        </template>
        <template #actions>
          <PlaybookLauncher
            :model-value="person.playbook"
            :person-name="person.fullName"
            :editable="canEdit"
            @save="savePlaybook"
          />
          <button
            v-if="canEdit"
            type="button"
            class="btn-secondary"
            aria-label="Edit details"
            title="Edit details"
            @click="editOpen = true"
          >
            <Edit2 class="h-4 w-4" aria-hidden="true" />
            <span class="hidden @3xl:inline" aria-hidden="true">Edit Details</span>
          </button>
          <CrmArchiveButton
            v-if="canEdit"
            compact
            :archived="Boolean(person.archived)"
            :name="person.fullName"
            noun="person"
            archive-note="They are hidden from lists, pickers and reminders; their touchpoints are kept."
            @toggle="toggleArchived"
          />
          <button
            v-if="canLog"
            type="button"
            class="btn-primary group"
            @click="
              touchpointLog.open({
                personIds: [person.id],
                organisationId: person.organisationId,
              })
            "
          >
            <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Log Touchpoint</span>
          </button>
        </template>
        <template #meta>
          <AppBadge v-if="person.archived" variant="neutral">Archived</AppBadge>
          <LevelDots kind="relationship" :value="person.relationshipLevel" show-name />
          <LevelDots kind="importance" :value="person.importanceLevel" show-name />
        </template>
        <template #toolbar>
          <AppDateRangePicker
            :id="periodId"
            v-model="dateRange"
            aria-label="Period for activity figures"
          />
        </template>
      </CrmDetailHeader>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <PersonMetricCards
          v-if="rollup"
          :person="person"
          :rollup="rollup"
          :period-label="periodLabel"
          :touchpoints-in-period="touchpointsInPeriod"
        />
        <OpenActionsCard
          :key="person.id"
          :filters="{ personIds: [person.id] }"
          :prefill="{ organisationId: person.organisationId, personIds: [person.id] }"
        />
        <AppCard
          :title="`Projects (${personProjects.length})`"
          description="Projects this person is involved in. Link people from a project's Relationships card."
          no-padding
          class="overflow-hidden"
        >
          <PipelineTable
            :projects="projectPage.items"
            empty-text="Not linked to any projects yet."
          />
          <AppPagination
            v-if="projectPage.totalPages > 1"
            class="border-t border-slate-100 px-6 py-3"
            :page="projectPage"
            label="Project pages"
            noun="projects"
            @change="setProjectPage"
          />
        </AppCard>
        <AppCard title="Touchpoint History">
          <template v-if="canLog" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="
                touchpointLog.open({
                  personIds: [person.id],
                  organisationId: person.organisationId,
                })
              "
            >
              <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
          </template>
          <TouchpointTimeline
            :key="person.id"
            :subject="{ kind: 'person', id: person.id }"
            show-unit
            :editable="canLog"
          />
        </AppCard>
      </div>

      <div class="space-y-6">
        <PersonDetailsCard :person="person" />
        <LevelsCard
          subject-type="person"
          :subject-id="person.id"
          :relationship-level="person.relationshipLevel"
          :importance-level="person.importanceLevel"
          :editable="canEdit"
          @change="
            (kind, value) =>
              setLevel(kind === 'relationship' ? 'relationshipLevel' : 'importanceLevel', value)
          "
        />
        <AppCard title="Connections">
          <ConnectionsEditor :person-id="person.id" :editable="canEdit" />
        </AppCard>
        <AppCard title="Links">
          <ResourceLinksEditor
            :model-value="person.links"
            :editable="canEdit"
            @update:model-value="saveLinks"
          />
        </AppCard>
      </div>
    </div>

    <PersonFormModal :is-open="editOpen" :person="person" @close="editOpen = false" />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { ArrowLeft, Edit2, MessageSquarePlus, Star } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import CrmDetailHeader from '@/components/crm/CrmDetailHeader.vue';
  import PipelineTable from '@/components/crm/pipeline/PipelineTable.vue';
  import ConnectionsEditor from '@/components/crm/people/ConnectionsEditor.vue';
  import OpenActionsCard from '@/components/crm/actions/OpenActionsCard.vue';
  import PersonMetricCards from '@/components/crm/people/PersonMetricCards.vue';
  import PersonDetailsCard from '@/components/crm/people/PersonDetailsCard.vue';
  import PlaybookLauncher from '@/components/crm/people/PlaybookLauncher.vue';
  import PersonFormModal from '@/components/crm/people/PersonFormModal.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import LevelsCard from '@/components/crm/levels/LevelsCard.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppDateRangePicker from '@/components/shared/ui/AppDateRangePicker.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import { usePersonActivityCount } from '@/composables/usePersonActivityCount';
  import { usePersonDetail } from '@/composables/usePersonDetail';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import {
    formatDateKey,
    formatDateRangeLabel,
    resolveDateRange,
    type DateRangeValue,
  } from '@/utils/date';
  import { computePersonRollup } from '@/utils/personRollups';
  import { byNewestProject } from '@/utils/project';

  const props = defineProps<{ personId: string }>();

  const crmStore = useCrmStore();
  const editOpen = ref(false);
  const personProjects = computed(() =>
    crmStore.projects.filter((p) => p.personIds?.includes(props.personId)).sort(byNewestProject),
  );
  const { page: projectPage, setPage: setProjectPage } = usePagination(personProjects, {
    pageSize: DETAIL_PAGE_SIZE.projects,
  });
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();

  const {
    person,
    unitPath,
    isHeld,
    canEdit,
    headerTagIds,
    inheritedAlertTags,
    savePlaybook,
    saveLinks,
    toggleMainContact,
    toggleArchived,
    setLevel,
  } = usePersonDetail(toRef(props, 'personId'));
  const canLog = computed(
    () =>
      crmStore.isLoaded &&
      isHeld.value &&
      (authStore.hasAccess('touchpoints', 'create') || authStore.hasAccess('touchpoints', 'edit')),
  );

  const { crm } = useCrmSettings();
  const periodId = useId();
  const dateRange = ref<DateRangeValue>({ preset: 'quarter' });
  const periodLabel = computed(() => formatDateRangeLabel(dateRange.value, 'prose'));
  const { touchpointsInPeriod } = usePersonActivityCount(toRef(props, 'personId'), dateRange);
  const rollup = computed(() => {
    if (!person.value) return undefined;
    const now = new Date();
    const { start, end } = resolveDateRange(dateRange.value, now);
    return computePersonRollup(person.value, crmStore.projects, crm.value, now, {
      from: formatDateKey(start),
      to: formatDateKey(end),
    });
  });

  const initials = computed(() =>
    (person.value?.fullName ?? '')
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );
  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
