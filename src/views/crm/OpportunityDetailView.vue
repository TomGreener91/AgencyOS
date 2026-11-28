<template>
  <AppLoadingScreen v-if="!crmStore.isLoaded" message="Loading opportunity..." />

  <AppPageLayout v-else-if="!opportunity">
    <div class="card-surface p-8 text-center">
      <p class="mb-4 text-sm font-medium text-slate-600">Opportunity not found.</p>
      <RouterLink :to="{ name: 'crm-opportunities' }" class="btn-secondary inline-flex">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        <span>Back to Opportunities</span>
      </RouterLink>
    </div>
  </AppPageLayout>

  <AppPageLayout v-else>
    <template #header>
      <div class="mb-4">
        <RouterLink
          :to="{ name: 'crm-opportunities' }"
          class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          <span>Back to Opportunities</span>
        </RouterLink>
      </div>

      <div
        class="flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center"
      >
        <div class="flex min-w-0 items-start gap-4">
          <div
            class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700"
            aria-hidden="true"
          >
            <Target class="h-8 w-8" />
          </div>
          <div class="min-w-0">
            <h1>{{ opportunity.name }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2.5">
              <RouterLink
                v-if="opportunity.clientId"
                :to="{ name: 'client-detail', params: { clientId: opportunity.clientId } }"
                class="text-primary text-sm font-medium hover:underline"
              >
                {{ pathOf(opportunity.clientId, orgIndex) }}
              </RouterLink>
              <span v-else class="text-sm text-slate-500 italic">No organisation yet</span>
              <AppBadge
                :variant="category === 'won' ? 'success' : category === 'lost' ? 'danger' : 'info'"
                >{{ stageName }}</AppBadge
              >
              <AppBadge variant="neutral"
                >{{ opportunity.strategicValue }} strategic value</AppBadge
              >
              <AppBadge v-if="opportunity.archived" variant="neutral">Archived</AppBadge>
              <span v-if="influenced" class="tag-chip bg-emerald-50 text-emerald-700"
                >Influenced</span
              >
              <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button v-if="canEdit" type="button" class="btn-secondary" @click="editOpen = true">
            <Edit2 class="h-4 w-4" aria-hidden="true" />
            <span>Edit Details</span>
          </button>
          <CrmArchiveButton
            v-if="canEdit"
            compact
            :archived="Boolean(opportunity.archived)"
            :name="opportunity.name"
            noun="opportunity"
            archive-note="It is hidden from lists, insights and reminders; people, touchpoints and projects keep their link."
            @toggle="toggleArchived"
          />
          <button
            v-if="canLog"
            type="button"
            class="btn-secondary group"
            @click="
              touchpointLog.open({
                opportunityIds: [opportunity.id],
                stakeholderIds: opportunity.stakeholderIds,
                clientId: opportunity.clientId,
              })
            "
          >
            <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Log Touchpoint</span>
          </button>
          <span
            :title="
              canCreateProject ? undefined : 'Assign an organisation before creating a project'
            "
          >
            <button
              v-if="canCreate"
              type="button"
              class="btn-primary"
              :disabled="!canCreateProject"
              @click="projectOpen = true"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
              <span>Create Project</span>
            </button>
          </span>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <div
          v-if="singleThreaded"
          role="status"
          class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800"
        >
          <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          This opportunity relies on
          {{ stakeholders.length === 0 ? 'no relationships' : 'a single relationship' }} — consider
          widening our contacts.
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <AppStatCard
            color="blue"
            title="Estimated Value"
            :value="
              opportunity.estimatedValue !== undefined
                ? formatCurrency(opportunity.estimatedValue)
                : '—'
            "
          />
          <AppStatCard color="green" title="Revenue (approved)" :value="formatCurrency(revenue)" />
          <AppStatCard color="indigo" title="Value Score" :value="opportunity.valueScore ?? '—'" />
          <AppStatCard color="purple" title="People Linked" :value="stakeholders.length" />
        </div>

        <AppCard
          title="Touchpoint History"
          description="Touchpoints about this opportunity or with its people."
        >
          <TouchpointTimeline
            :key="opportunity.id"
            :engagements="touchpoints"
            show-unit
            :editable="canLog"
          />
        </AppCard>

        <OrgProjectsCard :projects="linkedProjects" :can-create="false" />

        <AppCard v-if="opportunity.notes || opportunity.description" title="Notes">
          <p v-if="opportunity.description" class="mb-3 text-sm text-slate-700">
            {{ opportunity.description }}
          </p>
          <p v-if="opportunity.notes" class="text-sm whitespace-pre-line text-slate-700">
            {{ opportunity.notes }}
          </p>
        </AppCard>
      </div>

      <div class="space-y-6">
        <AppCard title="Opportunity Details">
          <dl class="space-y-3 text-sm">
            <div v-for="row in detailRows" :key="row.label" class="flex justify-between gap-3">
              <dt class="text-slate-600">{{ row.label }}</dt>
              <dd class="text-end font-medium text-slate-900">{{ row.value || '—' }}</dd>
            </div>
          </dl>
          <NextStepItem
            v-if="opportunity.nextStep"
            class="mt-4"
            :step="opportunity.nextStep"
            :target="{ kind: 'opportunity', id: opportunity.id }"
            :can-complete="canEdit"
          />
        </AppCard>

        <AppCard :title="`People (${stakeholders.length})`">
          <p v-if="stakeholders.length === 0" class="text-sm text-slate-500 italic">
            No people linked yet.
          </p>
          <div v-else class="space-y-2">
            <PersonCard v-for="person in stakeholders" :key="person.id" :person="person" />
          </div>
        </AppCard>
      </div>
    </div>

    <OpportunityFormModal
      :is-open="editOpen"
      :opportunity="opportunity"
      @close="editOpen = false"
    />
    <ProjectCreateModal
      :is-open="projectOpen"
      :preset-client-id="opportunity.clientId"
      @close="projectOpen = false"
      @created="(project) => linkProject(project.id)"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    ArrowLeft,
    Edit2,
    MessageSquarePlus,
    Plus,
    Target,
    TriangleAlert,
  } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, onMounted, ref, toRef } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmArchiveButton from '@/components/crm/CrmArchiveButton.vue';
  import OpportunityFormModal from '@/components/crm/opportunities/OpportunityFormModal.vue';
  import OrgProjectsCard from '@/components/crm/organisations/OrgProjectsCard.vue';
  import PersonCard from '@/components/crm/organisations/PersonCard.vue';
  import NextStepItem from '@/components/crm/touchpoints/NextStepItem.vue';
  import TouchpointTimeline from '@/components/crm/touchpoints/TouchpointTimeline.vue';
  import ProjectCreateModal from '@/components/projects/ProjectCreateModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useOpportunityDetail } from '@/composables/useOpportunityDetail';
  import { useProjectCreate } from '@/composables/useProjectCreate';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useAuthStore } from '@/stores/auth.store';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ConfigItem } from '@/types';
  import { formatCurrency, formatDate } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ opportunityId: string }>();

  const crmStore = useCrmStore();
  const { orgIndex } = storeToRefs(crmStore);
  const configLists = useConfigListsStore();
  const touchpointLog = useTouchpointLogStore();
  const authStore = useAuthStore();
  const { crm } = storeToRefs(useSettingsStore());
  const { staffName } = useStakeholderLabels();
  const { canCreateProject: canCreate } = useProjectCreate();
  const editOpen = ref(false);
  const projectOpen = ref(false);

  const {
    opportunity,
    stakeholders,
    touchpoints,
    linkedProjects,
    revenue,
    influenced,
    singleThreaded,
    category,
    canEdit,
    canCreateProject,
    linkProject,
    toggleArchived,
  } = useOpportunityDetail(toRef(props, 'opportunityId'));

  const canLog = computed(
    () =>
      authStore.hasAccess('engagements', 'create') || authStore.hasAccess('engagements', 'edit'),
  );
  const stageName = computed(
    () =>
      configLists.lookup('opportunityStages').get(opportunity.value?.stageId ?? '')?.name ??
      'Unknown stage',
  );
  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (opportunity.value?.tagIds ?? [])
      .map((tagId) => lookup.get(tagId))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });
  const detailRows = computed(() => {
    const o = opportunity.value;
    if (!o) return [];
    return [
      { label: 'Our lead', value: staffName(o.leadStaffId) },
      { label: crm.value.externalRefLabel, value: o.externalRef },
      { label: 'Involved since', value: o.involvedAt ? formatDate(o.involvedAt) : undefined },
      {
        label: 'Market',
        value: o.marketId ? configLists.lookup('markets').get(o.marketId)?.name : undefined,
      },
      { label: 'Created', value: o.createdAt ? formatDate(o.createdAt) : undefined },
    ];
  });

  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
