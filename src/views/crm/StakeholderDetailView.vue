<template>
  <AppLoader v-if="!crmStore.isLoaded" label="Loading person" />

  <AppCard v-else-if="!stakeholder">
    <p class="muted">This person could not be found.</p>
    <RouterLink :to="{ name: 'crm-people' }" class="btn-secondary mt-3">Back to people</RouterLink>
  </AppCard>

  <div v-else class="space-y-6">
    <CrmBreadcrumbs :client-id="stakeholder.clientId" :current="stakeholder.fullName" />

    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <h2>{{ stakeholder.fullName }}</h2>
          <button
            v-if="canEdit"
            type="button"
            class="group focus-visible:ring-primary rounded-full p-1 focus-visible:ring-2 focus-visible:outline-none"
            :aria-pressed="stakeholder.isMainContact"
            :aria-label="
              stakeholder.isMainContact ? 'Unmark as main contact' : 'Mark as main contact'
            "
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
          <AppBadge v-if="stakeholder.isMainContact" variant="warning">Main contact</AppBadge>
          <AppTagIcons :tag-ids="stakeholder.tagIds" size="md" />
          <AppBadge v-if="stakeholder.archived" variant="neutral">Archived</AppBadge>
        </div>
        <p class="muted">
          {{ [stakeholder.jobTitle, unitPath].filter(Boolean).join(' · ') }}
          <span v-if="ownerName"> · Owner: {{ ownerName }}</span>
        </p>
        <p class="flex flex-wrap gap-3 text-sm">
          <a
            v-if="stakeholder.email"
            :href="`mailto:${stakeholder.email}`"
            class="crumb-link text-blue-700"
            >{{ stakeholder.email }}</a
          >
          <a
            v-if="stakeholder.phone"
            :href="`tel:${stakeholder.phone}`"
            class="crumb-link text-blue-700"
            >{{ stakeholder.phone }}</a
          >
          <a
            v-if="stakeholder.profileUrl"
            :href="stakeholder.profileUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="crumb-link text-blue-700"
            >Profile</a
          >
        </p>
        <div v-if="tags.length" class="flex flex-wrap gap-1.5">
          <AppTagChip v-for="tag in tags" :key="tag.id" :tag="tag" />
        </div>
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <label :for="stageId" class="block">
          <span class="label-base">Journey stage</span>
          <select
            :id="stageId"
            class="input-base"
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
          <span>Edit</span>
        </button>
      </div>
    </header>

    <AppTagAlerts :tag-ids="alertTagIds" />

    <div class="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <AppTabs v-model="activeTab" :tabs="tabs" label="Person sections">
        <template #playbook>
          <PlaybookEditor
            :model-value="stakeholder.playbook"
            :editable="canEdit"
            @update:model-value="savePlaybook"
          />
        </template>
        <template #connections>
          <ConnectionsEditor :stakeholder-id="stakeholder.id" :editable="canEdit" />
        </template>
        <template #links>
          <ResourceLinksEditor
            :model-value="stakeholder.links"
            :editable="canEdit"
            @update:model-value="saveLinks"
          />
        </template>
        <template #roles>
          <RoleHistoryList :role-history="stakeholder.roleHistory" />
        </template>
      </AppTabs>

      <div class="space-y-4">
        <ScoresPanel
          subject="stakeholder"
          :subject-id="stakeholder.id"
          :latest="stakeholder.latestScore"
          :editable="canEdit"
        />
        <AppCard title="Contact">
          <dl class="space-y-2 text-sm">
            <div class="flex justify-between gap-2">
              <dt class="text-slate-600">Last touched</dt>
              <dd><RecencyIndicator :stakeholder="stakeholder" /></dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-slate-600">Frequency</dt>
              <dd class="font-medium text-slate-800">
                {{
                  stakeholder.cadence ? CADENCE_LABELS[stakeholder.cadence] : 'Workspace default'
                }}
              </dd>
            </div>
            <div v-if="stakeholder.nextStepDueAt" class="flex justify-between gap-2">
              <dt class="text-slate-600">Next step due</dt>
              <dd class="font-medium text-slate-800">
                {{ formatDate(stakeholder.nextStepDueAt) }}
              </dd>
            </div>
          </dl>
        </AppCard>
      </div>
    </div>

    <StakeholderFormModal
      :is-open="editOpen"
      :stakeholder="stakeholder"
      @close="editOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
  import { Edit2, Star } from 'lucide-vue-next';
  import { computed, onMounted, ref, toRef, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CrmBreadcrumbs from '@/components/crm/CrmBreadcrumbs.vue';
  import ConnectionsEditor from '@/components/crm/people/ConnectionsEditor.vue';
  import PlaybookEditor from '@/components/crm/people/PlaybookEditor.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import RoleHistoryList from '@/components/crm/people/RoleHistoryList.vue';
  import StakeholderFormModal from '@/components/crm/people/StakeholderFormModal.vue';
  import ResourceLinksEditor from '@/components/crm/ResourceLinksEditor.vue';
  import ScoresPanel from '@/components/crm/scoring/ScoresPanel.vue';
  import AppTagAlerts from '@/components/shared/tags/AppTagAlerts.vue';
  import AppTagChip from '@/components/shared/tags/AppTagChip.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppTabs from '@/components/shared/ui/AppTabs.vue';
  import { useStakeholderDetail } from '@/composables/useStakeholderDetail';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ConfigItem } from '@/types';
  import { CADENCE_LABELS } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ stakeholderId: string }>();

  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const stageId = useId();
  const editOpen = ref(false);
  const activeTab = ref('playbook');

  const {
    stakeholder,
    unitPath,
    canEdit,
    alertTagIds,
    savePlaybook,
    saveLinks,
    toggleMainContact,
    setStage,
  } = useStakeholderDetail(toRef(props, 'stakeholderId'));
  const { staffName } = useStakeholderLabels();

  const ownerName = computed(() => staffName(stakeholder.value?.ownerId));
  const stageOptions = computed(() =>
    configLists.items('journeyStages', { keepId: stakeholder.value?.journeyStageId }),
  );
  const tags = computed<ConfigItem[]>(() => {
    const lookup = configLists.lookup('tags');
    return (stakeholder.value?.tagIds ?? [])
      .map((tagId) => lookup.get(tagId))
      .filter((t): t is ConfigItem => Boolean(t && !t.archived));
  });
  const tabs = computed(() => [
    { id: 'playbook', label: 'Playbook' },
    { id: 'connections', label: 'Connections' },
    { id: 'links', label: 'Links' },
    { id: 'roles', label: 'Role history' },
  ]);

  const onStageChange = (value: string): void => {
    if (value) void setStage(value);
  };

  onMounted(() => {
    void crmStore.ensureLoaded();
  });
</script>
