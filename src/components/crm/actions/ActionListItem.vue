<template>
  <li class="group flex items-start gap-3 px-4 py-3 hover:bg-slate-50 sm:px-6">
    <button
      v-if="canEdit"
      type="button"
      class="focus-visible:ring-primary mt-0.5 rounded-full text-slate-500 hover:text-emerald-700 focus-visible:ring-2 focus-visible:outline-none"
      :aria-label="action.completedAt ? `Reopen: ${action.text}` : `Mark done: ${action.text}`"
      :title="action.completedAt ? 'Reopen' : 'Mark done'"
      :disabled="busy"
      @click="toggle"
    >
      <component
        :is="action.completedAt ? CheckCircle2 : Circle"
        class="h-5 w-5 motion-safe:transition-transform motion-safe:hover:scale-110"
        :class="action.completedAt ? 'text-emerald-600' : ''"
        aria-hidden="true"
      />
    </button>
    <div class="min-w-0 flex-1">
      <p
        class="font-semibold"
        :class="action.completedAt ? 'text-slate-500 line-through' : 'text-slate-900'"
      >
        {{ action.text }}
      </p>
      <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
        <span :class="dueClass">
          {{
            action.completedAt
              ? `Done ${formatDate(action.completedAt)}`
              : `Due ${formatDate(action.dueDate)}`
          }}
        </span>
        <span aria-hidden="true">·</span>
        <span>{{ staffName(action.ownerId) ?? 'Unassigned' }}</span>
        <template v-if="touchpoint">
          <span aria-hidden="true">·</span>
          <button
            type="button"
            class="crumb-link text-start"
            @click="touchpointLog.openView(touchpoint.id)"
          >
            {{ touchpoint.subject }}
          </button>
        </template>
        <template v-if="action.clientId && unitName">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'client-detail', params: { clientId: action.clientId } }"
            class="crumb-link"
            >{{ unitName }}</RouterLink
          >
        </template>
        <template v-for="person in people" :key="person.id">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'crm-person', params: { stakeholderId: person.id } }"
            class="crumb-link"
            >{{ person.fullName }}</RouterLink
          >
        </template>
      </p>
    </div>
    <div v-if="canEdit" class="flex shrink-0 gap-1">
      <button
        type="button"
        class="btn-ghost p-1.5"
        :aria-label="`Edit ${action.text}`"
        @click="emit('edit', action.id)"
      >
        <Edit2 class="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="btn-ghost p-1.5 hover:text-red-700"
        :aria-label="`Delete ${action.text}`"
        @click="emit('delete', action)"
      >
        <Trash2 class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  </li>
</template>

<script setup lang="ts">
  import { CheckCircle2, Circle, Edit2, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { RouterLink } from 'vue-router';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ActionItem, Stakeholder } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ action: ActionItem; canEdit: boolean }>();
  const emit = defineEmits<{ edit: [id: string]; delete: [action: ActionItem] }>();

  const crmStore = useCrmStore();
  const { engagementLookup, stakeholderLookup, orgIndex } = storeToRefs(crmStore);
  const touchpointLog = useTouchpointLogStore();
  const { staffName } = useStakeholderLabels();
  const busy = ref(false);

  const touchpoint = computed(() =>
    props.action.touchpointId ? engagementLookup.value.get(props.action.touchpointId) : undefined,
  );
  const unitName = computed(() =>
    props.action.clientId ? orgIndex.value.byId.get(props.action.clientId)?.name : undefined,
  );
  const people = computed(() =>
    props.action.stakeholderIds
      .map((id) => stakeholderLookup.value.get(id))
      .filter((s): s is Stakeholder => Boolean(s)),
  );
  const dueClass = computed(() =>
    !props.action.completedAt && isOverdue(props.action.dueDate, new Date())
      ? 'font-semibold text-red-700'
      : '',
  );

  const toggle = async (): Promise<void> => {
    busy.value = true;
    await crmStore.setActionDone(props.action.id, !props.action.completedAt);
    busy.value = false;
  };
</script>
