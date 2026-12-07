<template>
  <li class="group flex items-start gap-3 px-4 py-4 hover:bg-slate-50 sm:gap-4 sm:px-6">
    <span
      class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
      :class="typeClasses"
      :title="typeName"
      aria-hidden="true"
    >
      <component :is="getIcon(type?.icon ?? 'message-square')" class="motion-icon-pop h-4 w-4" />
    </span>

    <div class="min-w-0 flex-1">
      <div class="flex items-start justify-between gap-3">
        <h3 class="min-w-0 text-sm font-bold text-slate-900">
          <button
            type="button"
            class="crumb-link text-start"
            @click.stop="touchpointLog.openView(touchpoint.id)"
          >
            {{ touchpoint.subject }}
          </button>
        </h3>
        <div class="-me-2 -mt-1 flex shrink-0 items-center gap-1">
          <div class="me-1 hidden -space-x-1.5 sm:flex">
            <span
              v-for="member in touchpoint.internalAttendeeIds"
              :key="member"
              :title="staffName(member)"
              class="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
            >
              {{ (staffName(member) ?? '?').slice(0, 1).toUpperCase() }}
            </span>
          </div>
          <AppButton
            variant="ghost"
            size="sm"
            :aria-label="`Open ${touchpoint.subject}`"
            @click.stop="touchpointLog.openView(touchpoint.id)"
          >
            <Eye class="h-3.5 w-3.5" aria-hidden="true" />
            <span class="max-sm:sr-only">Open</span>
          </AppButton>
          <button
            v-if="canEdit"
            type="button"
            class="btn-ghost min-h-[32px] p-1.5"
            :aria-label="`Edit ${touchpoint.subject}`"
            title="Edit touchpoint"
            @click.stop="touchpointLog.openEdit(touchpoint.id)"
          >
            <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
        <span class="font-medium text-slate-700">{{ formatDate(touchpoint.date) }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ typeName }}</span>
        <template v-if="touchpoint.organisationId">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{
              name: 'organisation-detail',
              params: { organisationId: touchpoint.organisationId },
            }"
            class="crumb-link font-semibold text-slate-800"
            :title="pathOf(touchpoint.organisationId, orgIndex)"
            @click.stop
          >
            {{ orgIndex.byId.get(touchpoint.organisationId)?.name ?? 'Unknown' }}
          </RouterLink>
        </template>
        <template v-if="attendees.length">
          <span aria-hidden="true">·</span>
          <span>
            With
            <template v-for="(person, i) in attendees" :key="person.key">
              <RouterLink
                v-if="person.id"
                :to="{ name: 'crm-person', params: { personId: person.id } }"
                class="crumb-link font-medium"
                @click.stop
                >{{ person.name }}</RouterLink><span v-else>{{ person.name }}</span
              ><span v-if="i < attendees.length - 1">, </span>
            </template>
          </span>
        </template>
      </p>

      <p v-if="touchpoint.notes" class="mt-1.5 line-clamp-2 text-sm text-slate-600">
        {{ touchpoint.notes }}
      </p>
      <div v-if="actions.length" class="mt-2">
        <TouchpointActions :actions="actions" :can-complete="canEdit" />
      </div>
    </div>
  </li>
</template>

<script setup lang="ts">
  import { Edit2, Eye } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import TouchpointActions from '@/components/crm/actions/TouchpointActions.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { getIcon } from '@/constants/icons';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ActionItem, Touchpoint } from '@/types';
  import { formatDate } from '@/utils/format';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ touchpoint: Touchpoint; actions: ActionItem[]; canEdit: boolean }>();

  const { orgIndex, personLookup } = storeToRefs(useCrmStore());
  const configLists = useConfigListsStore();
  const touchpointLog = useTouchpointLogStore();
  const { staffName } = usePersonLabels();

  const type = computed(() =>
    props.touchpoint.typeId
      ? configLists.lookup('touchpointTypes').get(props.touchpoint.typeId)
      : undefined,
  );
  const typeName = computed(() => type.value?.name ?? 'Touchpoint');
  const typeClasses = computed(() => {
    const styles = UI_COLOR_MAP[type.value?.color ?? 'gray'];
    return [styles.bg, styles.text];
  });
  const attendees = computed(() => [
    ...(props.touchpoint.personIds ?? []).map((id) => ({
      key: id,
      id,
      name: personLookup.value.get(id)?.fullName ?? 'Unknown',
    })),
    ...props.touchpoint.externalAttendeeNames.map((name, i) => ({
      key: `ext-${i}`,
      id: undefined,
      name,
    })),
  ]);
</script>
