<template>
  <component
    :is="linkable ? RouterLink : 'div'"
    v-bind="linkable ? { to: { name: 'crm-person', params: { stakeholderId: person.id } } } : {}"
    class="group motion-lift block rounded-xl border-s-4 bg-white p-3 shadow-sm"
    :class="tierStyles.borderStart"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="truncate font-semibold text-slate-900">{{ person.fullName }}</p>
      <AppTagIcons :tag-ids="person.tagIds" />
    </div>
    <p v-if="person.jobTitle" class="truncate text-xs text-slate-600">{{ person.jobTitle }}</p>
    <div class="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
      <span v-if="tierName" class="tag-chip" :class="[tierStyles.bg, tierStyles.text]">{{
        tierName
      }}</span>
      <span v-if="stage" class="tag-chip bg-slate-100 text-slate-700">{{ stage.name }}</span>
      <span v-if="ownerName" class="text-slate-500">· {{ ownerName }}</span>
    </div>
    <p class="mt-1.5 text-xs text-slate-500">
      Last touched {{ formatRelativeDays(person.lastTouchpointAt, now).toLowerCase() }}
    </p>
  </component>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink, useRouter } from 'vue-router';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useSettingsStore } from '@/stores/settings.store';
  import { useStaffStore } from '@/stores/staff.store';
  import type { Stakeholder } from '@/types';
  import { formatRelativeDays } from '@/utils/format';

  const props = defineProps<{ person: Stakeholder }>();

  const router = useRouter();
  const configLists = useConfigListsStore();
  const { scoringModel } = storeToRefs(useSettingsStore());
  const { staffList } = storeToRefs(useStaffStore());
  const now = new Date();

  const linkable = computed(() => router.hasRoute('crm-person'));
  const stage = computed(() =>
    props.person.journeyStageId
      ? configLists.lookup('journeyStages').get(props.person.journeyStageId)
      : undefined,
  );
  const ownerName = computed(
    () => staffList.value.find((s) => s.id === props.person.ownerId)?.fullName,
  );
  const tier = computed(() => {
    const tierIds = props.person.latestScore?.tierIds ?? {};
    for (const dim of scoringModel.value?.dimensions ?? []) {
      if (dim.kind !== 'composite' || !tierIds[dim.id]) continue;
      const found = dim.tiers.find((t) => t.id === tierIds[dim.id]);
      if (found) return found;
    }
    return undefined;
  });
  const tierName = computed(() => tier.value?.name);
  const tierStyles = computed(() => UI_COLOR_MAP[tier.value?.color ?? 'gray']);
</script>
