<template>
  <div class="space-y-4">
    <p v-if="connections.length === 0" class="muted">No connections recorded.</p>
    <ul v-else class="space-y-2">
      <li
        v-for="c in connections"
        :key="`${c.direction}-${c.type}-${c.stakeholderId}`"
        class="group motion-lift flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"
      >
        <Network class="motion-icon-pop h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <span class="text-sm text-slate-600">{{ c.label }}</span>
        <RouterLink
          :to="{ name: 'crm-person', params: { stakeholderId: c.stakeholderId } }"
          class="crumb-link font-semibold text-slate-900"
        >
          {{ nameOf(c.stakeholderId) }}
        </RouterLink>
        <span v-if="c.note" class="truncate text-xs text-slate-500">— {{ c.note }}</span>
        <button
          v-if="editable && c.direction === 'outgoing'"
          type="button"
          class="btn-ghost ms-auto p-1.5"
          :aria-label="`Remove connection to ${nameOf(c.stakeholderId)}`"
          @click="remove(c.stakeholderId, c.type)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
        <span v-else-if="c.direction === 'incoming'" class="ms-auto text-xs text-slate-400"
          >Set on their profile</span
        >
      </li>
    </ul>

    <form
      v-if="editable"
      class="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2"
      @submit.prevent="add"
    >
      <div class="sm:col-span-2">
        <AppSearchableSelect
          v-model="targetIds"
          label="Person"
          :options="personOptions"
          :multi="false"
          placeholder="Choose someone…"
        />
      </div>
      <AppSelect
        :id="`${id}-type`"
        label="Relationship"
        :options="connectionTypeOptions"
        :model-value="type"
        @update:model-value="(v) => (type = v as StakeholderConnectionType)"
      />
      <label :for="`${id}-note`" class="block">
        <span class="label-base">Note</span>
        <input
          :id="`${id}-note`"
          v-model="note"
          type="text"
          class="input-base"
          placeholder="Optional"
        />
      </label>
      <button
        type="submit"
        class="btn-secondary group justify-self-end sm:col-span-2"
        :disabled="!targetIds.length"
      >
        <Plus class="h-4 w-4" aria-hidden="true" />
        <span>Add</span>
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
  import { Network, Plus, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { StakeholderConnectionType } from '@/types';
  import { CONNECTION_LABELS, connectionsFor } from '@/utils/connections';
  import { pathOf } from '@/utils/orgTree';

  const props = defineProps<{ stakeholderId: string; editable: boolean }>();

  const id = useId();
  const crmStore = useCrmStore();
  const { stakeholders, stakeholderLookup, orgIndex } = storeToRefs(crmStore);
  const targetIds = ref<string[]>([]);
  const type = ref<StakeholderConnectionType>('works_with');
  const note = ref('');
  const connectionTypeOptions: AppSelectOption[] = Object.entries(CONNECTION_LABELS).map(
    ([value, labels]) => ({ value, label: labels.outgoing }),
  );

  const connections = computed(() => connectionsFor(props.stakeholderId, stakeholders.value));
  const nameOf = (personId: string): string =>
    stakeholderLookup.value.get(personId)?.fullName ?? 'Unknown';
  const personOptions = computed(() =>
    stakeholders.value
      .filter((s) => !s.archived && s.id !== props.stakeholderId)
      .map((s) => ({ id: s.id, label: s.fullName, subLabel: pathOf(s.clientId, orgIndex.value) })),
  );

  const save = async (
    next: { stakeholderId: string; type: StakeholderConnectionType; note?: string }[],
  ) => {
    const self = stakeholderLookup.value.get(props.stakeholderId);
    if (self) await crmStore.saveStakeholder({ ...self, connections: next }, ['connections']);
  };

  const add = async (): Promise<void> => {
    const target = targetIds.value[0];
    const self = stakeholderLookup.value.get(props.stakeholderId);
    if (!target || !self) return;
    const others = self.connections.filter(
      (c) => !(c.stakeholderId === target && c.type === type.value),
    );
    await save([
      ...others,
      {
        stakeholderId: target,
        type: type.value,
        ...(note.value.trim() ? { note: note.value.trim() } : {}),
      },
    ]);
    targetIds.value = [];
    note.value = '';
  };

  const remove = async (target: string, kind: StakeholderConnectionType): Promise<void> => {
    const self = stakeholderLookup.value.get(props.stakeholderId);
    if (self)
      await save(self.connections.filter((c) => !(c.stakeholderId === target && c.type === kind)));
  };
</script>
