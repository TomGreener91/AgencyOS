<template>
  <AppLoadingScreen v-if="!stakeholder && !crmStore.isLoaded" message="Loading person..." />

  <AppPageLayout v-else-if="!stakeholder">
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

      <div class="@container rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex flex-col justify-between gap-6 @3xl:flex-row @3xl:items-center">
          <div class="flex min-w-0 items-start gap-4">
            <div
              class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-xl font-bold text-purple-700"
              aria-hidden="true"
            >
              {{ initials }}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h1 class="min-w-0">{{ stakeholder.fullName }}</h1>
                <button
                  v-if="canEdit"
                  type="button"
                  class="group focus-visible:ring-primary rounded-full p-1 focus-visible:ring-2 focus-visible:outline-none"
                  :aria-pressed="stakeholder.isMainContact"
                  :aria-label="
                    stakeholder.isMainContact ? 'Unmark as main contact' : 'Mark as main contact'
                  "
                  :title="stakeholder.isMainContact ? 'Main contact' : 'Mark as main contact'"
                  @click="toggleMainContact"
                >
                  <Star
                    class="motion-icon-wiggle h-5 w-5"
                    :class="
                      stakeholder.isMainContact ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                    "
                    aria-hidden="true"
                  />
                </button>
                <AppTagIcons
                  class="shrink-0"
                  :tag-ids="headerTagIds"
                  :inherited-from="inheritedAlertTags"
                  size="md"
                />
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-2.5">
                <span class="text-sm font-medium text-slate-600">{{
                  [stakeholder.jobTitle, unitPath].filter(Boolean).join(' • ')
                }}</span>
                <LevelDots kind="relationship" :value="stakeholder.relationshipLevel" show-name />
                <LevelDots kind="importance" :value="stakeholder.importanceLevel" show-name />
                <AppBadge v-if="stakeholder.archived" variant="neutral">Archived</AppBadge>
                <span
                  v-if="stakeholder.lastTouchpointAt"
                  class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                >
                  <Clock class="h-3 w-3" aria-hidden="true" />
                  <span>Last touched: {{ formatDate(stakeholder.lastTouchpointAt) }}</span>
                </span>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-3">
            <button v-if="canEdit" type="button" class="btn-secondary" @click="editOpen = true">
              <Edit2 class="h-4 w-4" aria-hidden="true" />
              <span>Edit Details</span>
            </button>
            <CrmArchiveButton
              v-if="canEdit"
              compact
              :archived="Boolean(stakeholder.archived)"
              :name="stakeholder.fullName"
              noun="person"
              archive-note="They are hidden from lists, pickers and reminders; their touchpoints and history are kept."
              @toggle="toggleArchived"
            />
            <button
              v-if="canLog"
              type="button"
              class="btn-primary group"
              @click="
                touchpointLog.open({
                  stakeholderIds: [stakeholder.id],
                  clientId: stakeholder.clientId,
                })
              "
            >
              <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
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
                  stakeholderIds: [stakeholder.id],
                  clientId: stakeholder.clientId,
                })
              "
            >
              <MessageSquarePlus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Touchpoint</span>
            </button>
          </template>
          <TouchpointTimeline
            :key="stakeholder.id"
            :engagements="personTouchpoints"
            show-unit
            :editable="canLog"
          />
        </AppCard>
        <AppCard
          title="Playbook"
          description="How to approach this person and what we want from the relationship."
        >
          <PlaybookEditor
            :model-value="stakeholder.playbook"
            :editable="canEdit"
            @update:model-value="savePlaybook"
          />
        </AppCard>
      </div>

      <div class="space-y-6">
        <PersonDetailsCard :person="stakeholder" />
        <LevelsCard
          subject-type="stakeholder"
          :subject-id="stakeholder.id"
          :relationship-level="stakeholder.relationshipLevel"
          :importance-level="stakeholder.importanceLevel"
          :editable="canEdit"
          @change="
            (kind, value) =>
              setLevel(kind === 'relationship' ? 'relationshipLevel' : 'importanceLevel', value)
          "
        />
        <AppCard title="Connections">
          <ConnectionsEditor :stakeholder-id="stakeholder.id" :editable="canEdit" />
        </AppCard>
        <AppCard title="Role History">
          <RoleHistoryList :role-history="stakeholder.roleHistory" />
        </AppCard>
        <AppCard title="Links">
          <ResourceLinksEditor
            :model-value="stakeholder.links"
            :editable="canEdit"
            @update:model-value="saveLinks"
          />
        </AppCard>
      </div>
    </div>

    <StakeholderFormModal
      :is-open="editOpen"
      :stakeholder="stakeholder"
      @close="editOpen = false"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { ArrowLeft, Clock, Edit2, MessageSquarePlus, Star } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import PipelineTable from '@/components/crm/pipeline/PipelineTable.vue';
  import ConnectionsEditor from '@/components/crm/people/ConnectionsEditor.vue';
  import PersonDetailsCard from '@/components/crm/people/PersonDetailsCard.vue';
  import PlaybookEditor from '@/components/crm/people/PlaybookEditor.vue';
  import RoleHistoryList from '@/components/crm/people/RoleHistoryList.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import LevelsCard from '@/components/crm/levels/LevelsCard.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import { DETAIL_PAGE_SIZE, usePagination } from '@/composables/usePagination';
  import { useStakeholderDetail } from '@/composables/useStakeholderDetail';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ stakeholderId: string }>();

  const crmStore = useCrmStore();
  const editOpen = ref(false);
  const personProjects = computed(() =>
    crmStore.projects.filter((p) => p.stakeholderIds?.includes(props.stakeholderId)),
  );
  const { page: projectPage, setPage: setProjectPage } = usePagination(personProjects, {
    pageSize: DETAIL_PAGE_SIZE.projects,
  });
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();

  const {
    stakeholder,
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
  } = useStakeholderDetail(toRef(props, 'stakeholderId'));
  const canLog = computed(
    () =>
      crmStore.isLoaded &&
      isHeld.value &&
      (authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit')),
  );

  const initials = computed(() =>
    (stakeholder.value?.fullName ?? '')
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );
  const personTouchpoints = computed(() =>
    crmStore.engagements
      .filter((e) => e.stakeholderIds?.includes(props.stakeholderId))
      .sort((a, b) => b.date.localeCompare(a.date)),
  );
  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
