<template>
  <AppModal
    :is-open="Boolean(action)"
    :title="action?.text ?? 'Action'"
    max-width="max-w-xl"
    @close="emit('close')"
  >
    <div v-if="action" class="space-y-5">
      <div class="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <ActionUrgencyBadge :action="action" />
        <span :class="urgency === 'overdue' ? 'font-semibold text-red-700' : ''">
          {{
            action.completedAt
              ? `Done ${formatDate(action.completedAt)}`
              : `Due ${formatDate(action.dueDate)}`
          }}
        </span>
      </div>

      <section>
        <h3 class="label-base">Description</h3>
        <p class="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">
          {{ action.description || 'No description.' }}
        </p>
      </section>

      <dl class="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt class="label-base">Owner</dt>
          <dd class="text-slate-800">{{ staffName(action.ownerId) ?? 'Unassigned' }}</dd>
        </div>
        <div>
          <dt class="label-base">Due</dt>
          <dd class="text-slate-800">{{ formatDate(action.dueDate) }}</dd>
        </div>
        <div v-if="action.organisationId">
          <dt class="label-base">Organisation</dt>
          <dd>
            <RouterLink
              :to="{
                name: 'organisation-detail',
                params: { organisationId: action.organisationId },
              }"
              class="crumb-link text-slate-800"
              @click="emit('close')"
              >{{ pathOf(action.organisationId, orgIndex) }}</RouterLink
            >
          </dd>
        </div>
        <div v-if="people.length">
          <dt class="label-base">People</dt>
          <dd class="text-slate-800">
            <template v-for="(person, i) in people" :key="person.id">
              <RouterLink
                :to="{ name: 'crm-person', params: { personId: person.id } }"
                class="crumb-link"
                @click="emit('close')"
                >{{ person.fullName }}</RouterLink><span v-if="i < people.length - 1">, </span>
            </template>
          </dd>
        </div>
        <div v-if="action.touchpointId">
          <dt class="label-base">From touchpoint</dt>
          <dd>
            <button
              type="button"
              class="crumb-link text-start text-slate-800"
              @click="openTouchpoint"
            >
              {{ action.touchpointSubject || 'Touchpoint' }}
            </button>
          </dd>
        </div>
        <div v-if="action.createdBy">
          <dt class="label-base">Added by</dt>
          <dd class="text-slate-800">
            {{ staffName(action.createdBy) ?? 'Unknown' }} · {{ formatDate(action.createdAt) }}
          </dd>
        </div>
      </dl>

      <ActionUpdates :action="action" :can-add="canEdit" />
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
        <button
          v-if="canEdit"
          type="button"
          class="btn-ghost text-red-700 hover:bg-red-50 hover:text-red-800 sm:me-auto"
          @click="action && emit('delete', action)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
          <span>Delete</span>
        </button>
        <button type="button" class="btn-secondary" @click="emit('close')">Close</button>
        <button
          v-if="canEdit && action"
          type="button"
          class="btn-secondary"
          :disabled="busy"
          @click="toggleDone"
        >
          <component
            :is="action.completedAt ? RotateCcw : CheckCircle2"
            class="h-4 w-4"
            aria-hidden="true"
          />
          <span>{{ action.completedAt ? 'Reopen' : 'Mark done' }}</span>
        </button>
        <button
          v-if="canEdit && action"
          type="button"
          class="btn-primary"
          @click="emit('edit', action.id)"
        >
          <Edit2 class="h-4 w-4" aria-hidden="true" />
          <span>Edit</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { CheckCircle2, Edit2, RotateCcw, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref } from 'vue';
  import { RouterLink } from 'vue-router';
  import ActionUpdates from '@/components/crm/actions/ActionUpdates.vue';
  import ActionUrgencyBadge from '@/components/crm/actions/ActionUrgencyBadge.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useCrmStore } from '@/stores/crm.store';
  import { useCrmActivityStore } from '@/stores/crmActivity.store';
  import { useToastStore } from '@/stores/toast.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ActionItem, Person } from '@/types';
  import { actionUrgency } from '@/utils/actionFilters';
  import { formatDate } from '@/utils/format';
  import { logger } from '@/utils/logger';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ action: ActionItem | null; canEdit: boolean }>();
  const emit = defineEmits<{
    close: [];
    edit: [id: string];
    delete: [action: ActionItem];
    /** The action after Mark done / Reopen, so the view stays current even if the list drops it. */
    changed: [action: ActionItem];
  }>();

  const crmStore = useCrmStore();
  const { personLookup, orgIndex } = storeToRefs(crmStore);
  const activity = useCrmActivityStore();
  const touchpointLog = useTouchpointLogStore();
  const toast = useToastStore();
  const { staffName } = usePersonLabels();
  const busy = ref(false);

  const urgency = computed(() =>
    props.action ? actionUrgency(props.action, new Date()) : 'later',
  );
  const people = computed(() =>
    (props.action?.personIds ?? [])
      .map((id) => personLookup.value.get(id))
      .filter((p): p is Person => Boolean(p)),
  );

  const toggleDone = async (): Promise<void> => {
    const current = props.action;
    if (!current) return;
    busy.value = true;
    const result = await crmStore.setActionDone(current.id, !current.completedAt);
    busy.value = false;
    if (!result.ok) return;
    const { completedAt: _completedAt, ...open } = current;
    emit(
      'changed',
      current.completedAt ? open : { ...open, completedAt: new Date().toISOString() },
    );
  };

  // Reads the touchpoint through the activity cache first, so a deleted one says so here.
  const openTouchpoint = async (): Promise<void> => {
    const id = props.action?.touchpointId;
    if (!id) return;
    try {
      const found = await activity.touchpoint(id);
      if (!found) {
        toast.error('That touchpoint no longer exists.');
        return;
      }
      emit('close');
      touchpointLog.openView(found.id);
    } catch (err: unknown) {
      logger.error('[crm] touchpoint load failed', err);
      toast.error('Unable to open the touchpoint.');
    }
  };
</script>
