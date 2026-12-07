<template>
  <li class="group relative flex items-start gap-3 px-4 py-3 hover:bg-slate-50 sm:px-6">
    <button
      v-if="canEdit"
      type="button"
      class="row-raise focus-visible:ring-primary mt-0.5 rounded-full text-slate-500 hover:text-emerald-700 focus-visible:ring-2 focus-visible:outline-none"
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
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          class="row-link crumb-link text-start font-semibold"
          :class="action.completedAt ? 'text-slate-500 line-through' : 'text-slate-900'"
          @click="emit('open', action)"
        >
          {{ action.text }}
        </button>
        <ActionUrgencyBadge :action="action" />
      </div>
      <p v-if="action.description" class="mt-0.5 line-clamp-1 text-sm text-slate-600">
        {{ action.description }}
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
        <template v-if="action.touchpointSubject">
          <span aria-hidden="true">·</span>
          <span>{{ action.touchpointSubject }}</span>
        </template>
        <template v-if="action.organisationId && unitName">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'organisation-detail', params: { organisationId: action.organisationId } }"
            class="row-raise crumb-link"
            >{{ unitName }}</RouterLink
          >
        </template>
        <template v-for="person in people" :key="person.id">
          <span aria-hidden="true">·</span>
          <RouterLink
            :to="{ name: 'crm-person', params: { personId: person.id } }"
            class="row-raise crumb-link"
            >{{ person.fullName }}</RouterLink
          >
        </template>
      </p>
    </div>
  </li>
</template>

<script setup lang="ts">
  import { CheckCircle2, Circle } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { RouterLink } from 'vue-router';
  import ActionUrgencyBadge from '@/components/crm/actions/ActionUrgencyBadge.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import type { ActionItem, Person } from '@/types';
  import { actionUrgency } from '@/utils/actionFilters';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ action: ActionItem; canEdit: boolean }>();
  const emit = defineEmits<{ open: [action: ActionItem] }>();

  const crmStore = useCrmStore();
  const { personLookup, orgIndex } = storeToRefs(crmStore);
  const { staffName } = usePersonLabels();
  const busy = ref(false);

  const unitName = computed(() =>
    props.action.organisationId
      ? orgIndex.value.byId.get(props.action.organisationId)?.name
      : undefined,
  );
  const people = computed(() =>
    props.action.personIds
      .map((id) => personLookup.value.get(id))
      .filter((s): s is Person => Boolean(s)),
  );
  const urgency = computed(() => actionUrgency(props.action, new Date()));
  const dueClass = computed(() =>
    urgency.value === 'overdue' ? 'font-semibold text-red-700' : '',
  );

  const toggle = async (): Promise<void> => {
    busy.value = true;
    await crmStore.setActionDone(props.action.id, !props.action.completedAt);
    busy.value = false;
  };
</script>
