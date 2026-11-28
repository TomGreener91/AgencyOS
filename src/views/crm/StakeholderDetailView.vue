<template>
  <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading person..." />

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

      <div
        class="flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center"
      >
        <div class="flex min-w-0 items-start gap-4">
          <div
            class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-xl font-bold text-purple-700"
            aria-hidden="true"
          >
            {{ initials }}
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1>{{ stakeholder.fullName }}</h1>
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
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-2.5">
              <span class="text-sm font-medium text-slate-600">{{
                [stakeholder.jobTitle, unitPath].filter(Boolean).join(' • ')
              }}</span>
              <AppBadge v-if="stageLabel" variant="info">{{ stageLabel }}</AppBadge>
              <AppBadge v-if="stakeholder.archived" variant="neutral">Archived</AppBadge>
              <span
                v-if="stakeholder.lastTouchpointAt"
                class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
              >
                <Clock class="h-3 w-3" aria-hidden="true" />
                <span>Last touched: {{ formatDate(stakeholder.lastTouchpointAt) }}</span>
              </span>
              <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <label :for="stageId" class="flex items-center gap-2">
            <span class="text-sm font-medium text-slate-600">Stage</span>
            <select
              :id="stageId"
              class="input-base w-auto bg-slate-50 py-2 font-medium"
              :value="stakeholder.journeyStageId ?? ''"
              :disabled="!canEdit"
              @change="onStageChange(($event.target as HTMLSelectElement).value)"
            >
              <option value="" disabled>Not set</option>
              <option v-for="stage in stageOptions" :key="stage.id" :value="stage.id">
                {{ stage.name }}
              </option>
            </select>
          </label>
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
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <AppTagAlerts :tag-ids="alertTagIds" />
        <ScoresPanel
          :key="stakeholder.id"
          subject="stakeholder"
          :subject-id="stakeholder.id"
          :latest="stakeholder.latestScore"
          :editable="canEdit"
        />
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
          :title="`Opportunities (${personOpportunities.length})`"
          no-padding
          class="overflow-hidden"
        >
          <template v-if="canEdit" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="opportunityOpen = true"
            >
              <Target class="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Opportunity</span>
            </button>
          </template>
          <OpportunityTable :opportunities="personOpportunities" />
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

    <OpportunityFormModal
      :is-open="opportunityOpen"
      :preset-client-id="stakeholder.clientId"
      :preset-stakeholder-ids="[stakeholder.id]"
      @close="opportunityOpen = false"
    />
    <StakeholderFormModal
      :is-open="editOpen"
      :stakeholder="stakeholder"
      @close="editOpen = false"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { ArrowLeft, Clock, Edit2, MessageSquarePlus, Star, Target } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import OpportunityFormModal from '@/components/crm/opportunities/OpportunityFormModal.vue';
  import OpportunityTable from '@/components/crm/opportunities/OpportunityTable.vue';
  import ConnectionsEditor from '@/components/crm/people/ConnectionsEditor.vue';
  import PersonDetailsCard from '@/components/crm/people/PersonDetailsCard.vue';
  import PlaybookEditor from '@/components/crm/people/PlaybookEditor.vue';
  import RoleHistoryList from '@/components/crm/people/RoleHistoryList.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import ScoresPanel from '@/components/crm/scoring/ScoresPanel.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagAlerts from '@/components/shared/tags/AppTagAlerts.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import { useStakeholderDetail } from '@/composables/useStakeholderDetail';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ConfigItem } from '@/types';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ stakeholderId: string }>();

  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const stageId = useId();
  const editOpen = ref(false);
  const opportunityOpen = ref(false);
  const personOpportunities = computed(() =>
    crmStore.opportunities.filter(
      (o) => !o.archived && o.stakeholderIds.includes(props.stakeholderId),
    ),
  );
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const canLog = computed(
    () =>
      authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit'),
  );

  const {
    stakeholder,
    unitPath,
    canEdit,
    alertTagIds,
    savePlaybook,
    saveLinks,
    toggleMainContact,
    toggleArchived,
    setStage,
  } = useStakeholderDetail(toRef(props, 'stakeholderId'));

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
  const stageOptions = computed(() =>
    configLists.items('journeyStages', { keepId: stakeholder.value?.journeyStageId }),
  );
  const stageLabel = computed(() =>
    stakeholder.value?.journeyStageId
      ? configLists.lookup('journeyStages').get(stakeholder.value.journeyStageId)?.name
      : undefined,
  );
  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (stakeholder.value?.tagIds ?? [])
      .map((tagId) => lookup.get(tagId))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });

  const onStageChange = (value: string): void => {
    if (value) void setStage(value);
  };

  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
