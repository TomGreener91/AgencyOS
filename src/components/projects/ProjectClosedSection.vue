<template>
  <AppCard title="Project Closeout" class="space-y-6">
    <!-- Outcome Banner / Inline Editor -->
    <div
      v-if="!isEditingOutcome"
      class="flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4"
      :class="
        project.closureType === 'Won'
          ? 'border-emerald-200 bg-emerald-50/70'
          : 'border-red-200 bg-red-50/70'
      "
    >
      <div class="flex items-start gap-3">
        <CheckCircle2
          v-if="project.closureType === 'Won'"
          class="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
          aria-hidden="true"
        />
        <XCircle v-else class="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
        <div>
          <h3 class="text-base font-bold text-slate-900">
            Project {{ project.closureType || 'Closed' }}
          </h3>
          <p class="mt-0.5 text-sm text-slate-700">
            {{
              project.closureReason ||
              (project.closureType === 'Won'
                ? 'Successfully delivered and closed.'
                : 'Closed without completion.')
            }}
          </p>
        </div>
      </div>

      <button
        v-if="canManage"
        type="button"
        aria-label="Edit project closeout outcome"
        title="Edit Outcome"
        class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-600 hover:bg-white/80 hover:text-slate-900 focus-visible:ring-2 focus-visible:outline-none"
        @click="openOutcomeEditor"
      >
        <Edit2 class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    <form
      v-else
      class="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4"
      @submit.prevent="saveOutcome"
    >
      <h3 class="text-sm font-bold text-slate-900">Update Project Status</h3>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AppSearchableSelect
          label="Outcome"
          placeholder="Select outcome..."
          :options="OUTCOME_OPTIONS"
          :model-value="[editOutcome]"
          :multi="false"
          @update:model-value="(ids) => (editOutcome = (ids[0] as ProjectClosureType) ?? 'Won')"
        />

        <AppSearchableSelect
          v-if="editOutcome === 'Lost' || editOutcome === 'Cancelled'"
          label="Reason Category"
          placeholder="Select reason..."
          :options="LOST_REASON_OPTIONS"
          :model-value="editCategory ? [editCategory] : []"
          :multi="false"
          @update:model-value="(ids) => (editCategory = ids[0] ?? '')"
        />
      </div>

      <label :for="detailsInputId" class="block">
        <span class="label-base">
          {{ editOutcome === 'Won' ? 'Summary' : 'Details / Notes' }}
        </span>
        <input
          :id="detailsInputId"
          v-model="editDetails"
          type="text"
          placeholder="Add closeout context..."
          class="input-base bg-white"
        />
      </label>

      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="btn-secondary"
          :disabled="processing"
          @click="isEditingOutcome = false"
        >
          Cancel
        </button>
        <button type="submit" class="btn-primary" :disabled="processing">Update Status</button>
      </div>
    </form>

    <!-- Won-Only KPIs & Department Breakdown -->
    <template v-if="project.closureType === 'Won'">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AppStatCard
          color="blue"
          title="Final Budget"
          :value="`£${Math.round(finalBudget).toLocaleString()}`"
        />
        <AppStatCard
          color="indigo"
          title="Total Spend"
          :value="`£${Math.round(totalSpend).toLocaleString()}`"
        />
        <AppStatCard
          :color="unclaimedBudget > 0 ? 'red' : unclaimedBudget < 0 ? 'amber' : 'emerald'"
          :title="
            unclaimedBudget > 0
              ? 'Unclaimed Budget (Loss)'
              : unclaimedBudget < 0
                ? 'Overspend'
                : 'Balanced'
          "
          :value="`£${Math.round(Math.abs(unclaimedBudget)).toLocaleString()}`"
        />
      </div>

      <div class="overflow-hidden rounded-2xl border border-slate-200">
        <div class="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <PieChart class="h-4 w-4 text-slate-600" aria-hidden="true" />
          <h3 class="text-sm font-bold text-slate-900">Department Breakdown</h3>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-start text-sm">
            <thead
              class="border-b border-slate-200 bg-white text-xs font-semibold text-slate-600 uppercase"
            >
              <tr>
                <th scope="col" class="px-4 py-3 text-start">Department</th>
                <th scope="col" class="px-4 py-3 text-end">Hours</th>
                <th scope="col" class="px-4 py-3 text-end">Cost / Value</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-if="departmentBreakdown.length === 0">
                <td colspan="3" class="p-6 text-center text-xs text-slate-600">
                  No billable allocations recorded.
                </td>
              </tr>
              <tr v-for="dept in departmentBreakdown" :key="dept.name" class="hover:bg-slate-50">
                <td class="px-4 py-3 font-semibold text-slate-900">{{ dept.name }}</td>
                <td class="px-4 py-3 text-end text-slate-700">{{ dept.hours.toFixed(1) }}h</td>
                <td class="px-4 py-3 text-end font-semibold text-slate-900">
                  £{{ Math.round(dept.cost).toLocaleString() }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- Closeout Notes -->
    <div>
      <label :for="closeoutNotesId" class="block">
        <span class="label-base">Closeout Notes &amp; Learnings</span>
        <textarea
          :id="closeoutNotesId"
          v-model="notesDraft"
          rows="4"
          :readonly="!canEditNotes"
          placeholder="Document project outcomes, retrospectives, and key takeaways..."
          class="input-base"
          @blur="emitNotesSave"
        />
      </label>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { CheckCircle2, Edit2, PieChart, XCircle } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import type { DepartmentSpend } from '@/composables/useProjectDetail';
  import type { Project, ProjectClosureType, SelectOption } from '@/types';

  const props = defineProps<{
    project: Project;
    finalBudget: number;
    totalSpend: number;
    departmentBreakdown: DepartmentSpend[];
    canManage: boolean;
    canEditNotes: boolean;
    processing: boolean;
    onSaveOutcome: (type: ProjectClosureType, reason: string) => Promise<boolean>;
    onSaveNotes: (notes: string) => Promise<void>;
  }>();

  const LOST_REASONS = [
    'Budget Constraints',
    'Competitor Selected',
    'Internal Client Decision',
    'Timing / Delays',
    'Capabilities Mismatch',
    'Ghosted / No Response',
    'Project Cancelled',
    'Other',
  ];

  const OUTCOME_OPTIONS: SelectOption[] = [
    { id: 'Won', label: 'Won / Completed' },
    { id: 'Lost', label: 'Lost' },
    { id: 'Cancelled', label: 'Cancelled' },
  ];

  const LOST_REASON_OPTIONS: SelectOption[] = LOST_REASONS.map((r) => ({ id: r, label: r }));

  const detailsInputId = useId();
  const closeoutNotesId = useId();

  const isEditingOutcome = ref(false);
  const editOutcome = ref<ProjectClosureType>('Won');
  const editCategory = ref('');
  const editDetails = ref('');
  const notesDraft = ref('');

  const unclaimedBudget = computed(() => props.finalBudget - props.totalSpend);

  watch(
    () => props.project.closeoutNotes,
    (next) => {
      notesDraft.value = next ?? '';
    },
    { immediate: true },
  );

  const openOutcomeEditor = (): void => {
    editOutcome.value = props.project.closureType ?? 'Won';
    const rawReason = props.project.closureReason ?? '';
    const matchedPrefix = LOST_REASONS.find((cat) => rawReason.startsWith(`${cat}: `));
    if (matchedPrefix) {
      editCategory.value = matchedPrefix;
      editDetails.value = rawReason.slice(matchedPrefix.length + 2);
    } else {
      editCategory.value = '';
      editDetails.value = rawReason;
    }
    isEditingOutcome.value = true;
  };

  const saveOutcome = async (): Promise<void> => {
    const details = editDetails.value.trim();
    const formattedReason =
      (editOutcome.value === 'Lost' || editOutcome.value === 'Cancelled') && editCategory.value
        ? details
          ? `${editCategory.value}: ${details}`
          : editCategory.value
        : details;

    const ok = await props.onSaveOutcome(editOutcome.value, formattedReason);
    if (ok) {
      isEditingOutcome.value = false;
    }
  };

  const emitNotesSave = (): void => {
    if (!props.canEditNotes) return;
    void props.onSaveNotes(notesDraft.value);
  };
</script>
