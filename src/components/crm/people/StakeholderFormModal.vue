<template>
  <AppModal
    :is-open="isOpen"
    :title="stakeholder ? `Edit ${stakeholder.fullName}` : 'New person'"
    max-width="max-w-3xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <form :id="id" class="grid gap-4 md:grid-cols-2" @submit.prevent="handleSave">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 md:col-span-2"
      >
        {{ error }}
      </div>

      <label :for="`${id}-name`" class="block">
        <span class="label-base">Full name *</span>
        <input
          :id="`${id}-name`"
          v-model="draft.fullName"
          type="text"
          required
          class="input-base"
        />
      </label>
      <label :for="`${id}-title`" class="block">
        <span class="label-base">Job title</span>
        <input :id="`${id}-title`" v-model="draft.jobTitle" type="text" class="input-base" />
      </label>

      <div class="md:col-span-2">
        <OrgUnitPicker v-model="draft.clientId" label="Organisation or department" required />
        <p v-if="stakeholder && draft.clientId !== stakeholder.clientId" class="muted mt-1">
          Moving them keeps their history; their previous role is added to role history.
        </p>
      </div>

      <label :for="`${id}-email`" class="block">
        <span class="label-base">Email</span>
        <input :id="`${id}-email`" v-model="draft.email" type="email" class="input-base" />
      </label>
      <label :for="`${id}-phone`" class="block">
        <span class="label-base">Phone</span>
        <input :id="`${id}-phone`" v-model="draft.phone" type="tel" class="input-base" />
      </label>
      <label :for="`${id}-url`" class="block md:col-span-2">
        <span class="label-base">Profile link</span>
        <input
          :id="`${id}-url`"
          v-model="draft.profileUrl"
          type="url"
          class="input-base"
          placeholder="https://…"
        />
      </label>

      <label
        :for="`${id}-main`"
        class="flex items-center gap-3 text-sm font-medium text-slate-700 md:col-span-2"
      >
        <input
          :id="`${id}-main`"
          v-model="draft.isMainContact"
          type="checkbox"
          class="h-4 w-4 rounded border-slate-300"
        />
        Main contact for their organisation
      </label>

      <label :for="`${id}-owner`" class="block">
        <span class="label-base">Relationship owner</span>
        <select :id="`${id}-owner`" v-model="draft.ownerId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="s in options.staff" :key="s.id" :value="s.id">{{ s.label }}</option>
        </select>
      </label>
      <AppSearchableSelect
        v-model="draft.supportingOwnerIds"
        label="Also known by"
        :options="options.staff"
        placeholder="Other staff…"
      />

      <label :for="`${id}-stage`" class="block">
        <span class="label-base">Journey stage</span>
        <select :id="`${id}-stage`" v-model="draft.journeyStageId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="s in stageOptions" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <label :for="`${id}-cadence`" class="block">
        <span class="label-base">Contact frequency</span>
        <select :id="`${id}-cadence`" v-model="draft.cadence" class="input-base">
          <option :value="undefined">Workspace default</option>
          <option v-for="(label, value) in CADENCE_LABELS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </label>

      <label :for="`${id}-arch`" class="block">
        <span class="label-base">Archetype</span>
        <select :id="`${id}-arch`" v-model="draft.archetypeId" class="input-base">
          <option :value="undefined">—</option>
          <option
            v-for="a in listOptions('archetypes', draft.archetypeId)"
            :key="a.id"
            :value="a.id"
          >
            {{ a.name }}
          </option>
        </select>
      </label>
      <label :for="`${id}-level`" class="block">
        <span class="label-base">Leadership level</span>
        <select :id="`${id}-level`" v-model="draft.leadershipLevelId" class="input-base">
          <option :value="undefined">—</option>
          <option
            v-for="l in listOptions('leadershipLevels', draft.leadershipLevelId)"
            :key="l.id"
            :value="l.id"
          >
            {{ l.name }}
          </option>
        </select>
      </label>

      <AppSearchableSelect
        v-model="draft.sectorIds"
        label="Sectors"
        :options="options.sectors"
        placeholder="Any…"
      />
      <label :for="`${id}-market`" class="block">
        <span class="label-base">Market</span>
        <select :id="`${id}-market`" v-model="draft.marketId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="m in listOptions('markets', draft.marketId)" :key="m.id" :value="m.id">
            {{ m.name }}
          </option>
        </select>
      </label>
      <label :for="`${id}-region`" class="block">
        <span class="label-base">Region</span>
        <select :id="`${id}-region`" v-model="draft.regionId" class="input-base">
          <option :value="undefined">—</option>
          <option v-for="r in options.regions" :key="r.id" :value="r.id">{{ r.label }}</option>
        </select>
      </label>

      <div class="md:col-span-2">
        <AppTagPicker v-model="draft.tagIds" entity="stakeholder" />
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button :form="id" type="submit" class="btn-primary" :disabled="saving">
          <AppLoader v-if="saving" :size="16" label="Saving" color-class="text-white" />
          <span>{{ stakeholder ? 'Save changes' : 'Add person' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { computed, useId, watch } from 'vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import AppTagPicker from '@/components/shared/tags/AppTagPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrmFilterOptions } from '@/composables/useCrmFilterOptions';
  import { useStakeholderForm } from '@/composables/useStakeholderForm';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { ConfigItem, ConfigListKey, Stakeholder } from '@/types';
  import { CADENCE_LABELS } from '@/utils/cadence';

  const props = withDefaults(
    defineProps<{ isOpen: boolean; stakeholder?: Stakeholder | null; presetClientId?: string }>(),
    { stakeholder: null, presetClientId: undefined },
  );
  const emit = defineEmits<{ close: []; saved: [id: string] }>();

  const id = useId();
  const configLists = useConfigListsStore();
  const options = useCrmFilterOptions('stakeholder');
  const { draft, error, saving, reset, save } = useStakeholderForm();

  const listOptions = (key: ConfigListKey, keepId?: string): ConfigItem[] =>
    configLists.items(key, { keepId });
  const stageOptions = computed(() => listOptions('journeyStages', draft.value.journeyStageId));

  watch(
    () => props.isOpen,
    (open) => {
      if (open) reset(props.stakeholder, props.presetClientId);
    },
    { immediate: true },
  );

  const handleSave = async (): Promise<void> => {
    const savedId = await save();
    if (!savedId) return;
    emit('saved', savedId);
    emit('close');
  };
</script>
