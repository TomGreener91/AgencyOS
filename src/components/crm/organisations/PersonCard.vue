<template>
  <component
    :is="linkable ? RouterLink : 'div'"
    v-bind="linkable ? { to: { name: 'crm-person', params: { stakeholderId: person.id } } } : {}"
    class="card-surface group motion-lift block border-s-4 p-3"
    :style="{
      borderInlineStartColor: person.archived
        ? '#94a3b8'
        : person.isMainContact
          ? '#f59e0b'
          : '#3b82f6',
    }"
  >
    <div class="flex items-start justify-between gap-2">
      <p class="truncate font-semibold text-slate-900">{{ person.fullName }}</p>
      <AppTagIcons :tag-ids="person.tagIds" />
    </div>
    <p v-if="person.jobTitle" class="truncate text-xs text-slate-600">{{ person.jobTitle }}</p>
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <LevelDots kind="relationship" :value="person.relationshipLevel" />
      <LevelDots kind="importance" :value="person.importanceLevel" />
    </div>
    <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
      <RecencyIndicator :stakeholder="person" />
      <span v-if="ownerName" class="truncate text-slate-500">{{ ownerName }}</span>
    </div>
  </component>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink, useRouter } from 'vue-router';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import { useStaffStore } from '@/stores/staff.store';
  import type { Stakeholder } from '@/types';

  const props = defineProps<{ person: Stakeholder }>();

  const router = useRouter();
  const { staffList } = storeToRefs(useStaffStore());

  const linkable = computed(() => router.hasRoute('crm-person'));
  const ownerName = computed(
    () => staffList.value.find((s) => s.id === props.person.ownerId)?.fullName,
  );
</script>
