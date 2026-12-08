<template>
  <!-- 1. Quote Template Selection Modal -->
  <AppModal
    :is-open="isTemplateModalOpen"
    title="New Quote"
    max-width="max-w-2xl"
    @close="emit('closeTemplateModal')"
  >
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <AppCard interactive class="group" @select="emit('selectTemplate', null)">
        <div class="flex items-start gap-3">
          <div class="rounded-xl bg-blue-50 p-2.5 text-blue-700" aria-hidden="true">
            <FileText class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900 group-hover:text-blue-700">Blank Quote</h3>
            <p class="mt-1 text-xs text-slate-600">Start from scratch with a clean slate.</p>
          </div>
        </div>
      </AppCard>

      <AppCard
        v-for="tpl in quoteTemplates"
        :key="tpl.id"
        interactive
        class="group"
        @select="emit('selectTemplate', tpl)"
      >
        <div class="flex items-start gap-3">
          <div class="rounded-xl bg-indigo-50 p-2.5 text-indigo-700" aria-hidden="true">
            <LayoutTemplate class="h-5 w-5" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
              {{ tpl.name }}
            </h3>
            <p class="mt-1 text-xs text-slate-600">{{ tpl.description }}</p>
          </div>
        </div>
      </AppCard>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn-secondary" @click="emit('closeTemplateModal')">
          Cancel
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 2. Budget Edit Modal -->
  <AppModal
    :is-open="isBudgetModalOpen"
    title="Update Estimated Budget"
    max-width="max-w-sm"
    :close-on-backdrop="!processing"
    :dirty="budgetDirty"
    @close="emit('closeBudgetModal')"
  >
    <form :id="budgetFormId" class="space-y-4" @submit.prevent="submitBudget">
      <label :for="budgetInputId" class="block">
        <span class="label-base">Budget Value (£)</span>
        <input
          :id="budgetInputId"
          v-model.number="budgetDraft"
          type="number"
          min="0"
          step="100"
          required
          class="input-base"
        />
      </label>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
          Cancel
        </button>
        <button :form="budgetFormId" type="submit" :disabled="processing" class="btn-primary">
          Save Budget
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 3. Edit Project Details Modal -->
  <AppModal
    :is-open="isEditProjectOpen"
    title="Edit Project Details"
    max-width="max-w-2xl"
    :close-on-backdrop="!processing"
    :dirty="editProjectDirty"
    @close="emit('closeEditProject')"
  >
    <form :id="editProjFormId" class="space-y-4" @submit.prevent="submitProjectEdit">
      <div
        v-if="editProjectError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ editProjectError }}
      </div>

      <label :for="editNameId" class="block">
        <span class="label-base">Project Name</span>
        <input :id="editNameId" v-model="editForm.name" type="text" required class="input-base" />
      </label>

      <OrgUnitPicker
        :model-value="editForm.organisationId || undefined"
        label="Organisation"
        required
        @update:model-value="(id) => (editForm.organisationId = id ?? '')"
      />

      <label :for="editDescId" class="block">
        <span class="label-base">Description</span>
        <textarea :id="editDescId" v-model="editForm.description" rows="3" class="input-base" />
      </label>

      <ProjectRelationshipFields v-model="editForm.relationship" />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="editStartId" class="block">
          <span class="label-base">Start Date</span>
          <input
            :id="editStartId"
            v-model="editForm.startDate"
            type="date"
            required
            class="input-base"
          />
        </label>

        <label :for="editDueId" class="block">
          <span class="label-base">Due Date</span>
          <input :id="editDueId" v-model="editForm.dueDate" type="date" class="input-base" />
        </label>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="editUpliftId" class="block">
          <span class="label-base">Uplift Multiplier</span>
          <input
            :id="editUpliftId"
            v-model.number="editForm.defaultUpliftMultiplier"
            type="number"
            min="1"
            step="0.1"
            required
            class="input-base"
          />
        </label>

        <label :for="editColorId" class="block">
          <span class="label-base">Display Color</span>
          <span
            class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
          >
            <input
              :id="editColorId"
              v-model="editForm.color"
              type="color"
              class="h-7 w-10 cursor-pointer rounded border-none bg-transparent p-0"
            />
            <span class="font-mono text-xs font-semibold text-slate-700">{{ editForm.color }}</span>
          </span>
        </label>
      </div>

      <label
        :for="editExternalId"
        class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
      >
        <input
          :id="editExternalId"
          v-model="editForm.isExternal"
          type="checkbox"
          class="text-primary focus:ring-primary mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          <span class="block text-sm font-bold text-slate-900">External Project</span>
          <span class="block text-xs text-slate-600">Applies 8% Levy to quotes.</span>
        </span>
      </label>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
          Cancel
        </button>
        <button :form="editProjFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
          <span>{{ processing ? 'Saving...' : 'Save Changes' }}</span>
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 4. Add Expense Modal -->
  <AppModal
    :is-open="isExpenseModalOpen"
    title="Add Expense"
    max-width="max-w-md"
    :close-on-backdrop="!processing"
    :dirty="expenseDirty"
    @close="emit('closeExpenseModal')"
  >
    <form :id="expenseFormId" class="space-y-4" @submit.prevent="submitExpense">
      <div
        v-if="expenseError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ expenseError }}
      </div>

      <label :for="expDescId" class="block">
        <span class="label-base">Description</span>
        <input
          :id="expDescId"
          v-model="expenseForm.description"
          type="text"
          required
          placeholder="e.g. Cloud Hosting"
          class="input-base"
        />
      </label>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="expAmountId" class="block">
          <span class="label-base">Amount (£)</span>
          <input
            :id="expAmountId"
            v-model.number="expenseForm.amount"
            type="number"
            min="0"
            step="0.01"
            required
            class="input-base"
          />
        </label>

        <label :for="expDateId" class="block">
          <span class="label-base">Date</span>
          <input
            :id="expDateId"
            v-model="expenseForm.date"
            type="date"
            required
            class="input-base"
          />
        </label>
      </div>

      <AppSearchableSelect
        label="Category"
        placeholder="Select category..."
        :options="EXPENSE_CATEGORY_OPTIONS"
        :model-value="[expenseForm.category]"
        :multi="false"
        @update:model-value="
          (ids) => (expenseForm.category = (ids[0] as ProjectExpense['category']) ?? 'Other')
        "
      />
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
          Cancel
        </button>
        <button :form="expenseFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Adding" color-class="text-white" />
          <span>Add Expense</span>
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 5. AI Resource Optimization Modal -->
  <AppModal
    :is-open="isOptimizationModalOpen"
    title="AI Resource Optimization"
    max-width="max-w-2xl"
    :close-on-backdrop="!processing"
    @close="emit('closeOptimizationModal')"
  >
    <div class="space-y-4">
      <div
        class="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900"
      >
        <span class="flex items-center gap-2 font-semibold">
          <Sparkles class="h-4 w-4 text-indigo-700" aria-hidden="true" />
          <span>Proposed Strategy for Remaining Budget</span>
        </span>
        <span class="font-bold">£{{ Math.round(remainingBudget).toLocaleString() }}</span>
      </div>

      <div
        v-if="suggestions.length === 0"
        class="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-600"
      >
        No eligible allocations could be suggested for the remaining budget.
      </div>

      <div v-else class="overflow-x-auto rounded-xl border border-slate-200">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-4 py-3 text-start">Staff Member</th>
              <th scope="col" class="px-4 py-3 text-start">Role</th>
              <th scope="col" class="px-4 py-3 text-end">Hours</th>
              <th scope="col" class="px-4 py-3 text-end">Value</th>
              <th scope="col" class="px-4 py-3 text-start">Reasoning</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="item in suggestions" :key="item.staffId">
              <td class="px-4 py-3 font-bold text-slate-900">{{ item.staffName }}</td>
              <td class="px-4 py-3 text-slate-700">{{ item.jobTitle }}</td>
              <td class="px-4 py-3 text-end font-semibold text-slate-900">{{ item.hours }}h</td>
              <td class="px-4 py-3 text-end font-semibold text-slate-900">
                £{{ Math.round(item.totalValue).toLocaleString() }}
              </td>
              <td class="px-4 py-3 text-xs text-slate-600">{{ item.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <template v-if="suggestions.length > 0" #footer>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span class="text-sm font-bold text-slate-900">
          Proposed: £{{ Math.round(proposedTotal).toLocaleString() }}
        </span>
        <div class="flex gap-2">
          <button
            type="button"
            class="btn-secondary"
            :disabled="processing"
            @click="emit('closeOptimizationModal')"
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="processing"
            @click="applySuggestions"
          >
            <AppLoader v-if="processing" :size="16" label="Applying" color-class="text-white" />
            <Check v-else class="h-4 w-4" aria-hidden="true" />
            <span>Apply Allocation</span>
          </button>
        </div>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Check, FileText, LayoutTemplate, Sparkles } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import OrgUnitPicker from '@/components/crm/OrgUnitPicker.vue';
  import ProjectRelationshipFields from '@/components/projects/ProjectRelationshipFields.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
  import type {
    EditProjectPayload,
    NewExpensePayload,
    OptimizationSuggestion,
  } from '@/composables/useProjectDetail';
  import type { Project, ProjectExpense, QuoteTemplate, SelectOption } from '@/types';
  import { relationshipDraftFrom } from '@/utils/projectRelationship';

  const props = defineProps<{
    project: Project;
    quoteTemplates: QuoteTemplate[];
    defaultToday: string;
    processing: boolean;
    remainingBudget: number;
    suggestions: OptimizationSuggestion[];
    isTemplateModalOpen: boolean;
    isBudgetModalOpen: boolean;
    isEditProjectOpen: boolean;
    isExpenseModalOpen: boolean;
    isOptimizationModalOpen: boolean;
    onSaveBudget: (budget: number) => Promise<boolean>;
    onSaveProject: (payload: EditProjectPayload) => Promise<{ ok: boolean; error?: string }>;
    onAddExpense: (payload: NewExpensePayload) => Promise<{ ok: boolean; error?: string }>;
    onApplyOptimization: (suggestions: OptimizationSuggestion[]) => Promise<boolean>;
  }>();

  const emit = defineEmits<{
    closeTemplateModal: [];
    selectTemplate: [tpl: QuoteTemplate | null];
    closeBudgetModal: [];
    closeEditProject: [];
    closeExpenseModal: [];
    closeOptimizationModal: [];
  }>();

  const EXPENSE_CATEGORY_OPTIONS: SelectOption[] = [
    { id: 'Software', label: 'Software' },
    { id: 'Travel', label: 'Travel' },
    { id: 'Equipment', label: 'Equipment' },
    { id: 'External', label: 'External Service' },
    { id: 'Other', label: 'Other' },
  ];

  const budgetFormId = useId();
  const budgetInputId = useId();
  const editProjFormId = useId();
  const editNameId = useId();
  const editDescId = useId();
  const editStartId = useId();
  const editDueId = useId();
  const editUpliftId = useId();
  const editColorId = useId();
  const editExternalId = useId();
  const expenseFormId = useId();
  const expDescId = useId();
  const expAmountId = useId();
  const expDateId = useId();

  const budgetDraft = ref(0);
  const editProjectError = ref<string | null>(null);
  const expenseError = ref<string | null>(null);

  const editForm = ref<EditProjectPayload>({
    name: '',
    organisationId: '',
    description: '',
    startDate: props.defaultToday,
    dueDate: '',
    defaultUpliftMultiplier: 1.6,
    color: '#3b82f6',
    isExternal: false,
    relationship: relationshipDraftFrom(),
  });

  const expenseForm = ref<NewExpensePayload>({
    description: '',
    amount: 0,
    date: props.defaultToday,
    category: 'Software',
  });

  const { dirty: budgetDirty } = useUnsavedChanges(
    () => props.isBudgetModalOpen,
    () => budgetDraft.value,
  );
  const { dirty: editProjectDirty } = useUnsavedChanges(
    () => props.isEditProjectOpen,
    () => editForm.value,
  );
  const { dirty: expenseDirty } = useUnsavedChanges(
    () => props.isExpenseModalOpen,
    () => expenseForm.value,
  );

  const proposedTotal = computed(() => props.suggestions.reduce((sum, s) => sum + s.totalValue, 0));

  watch(
    () => props.isBudgetModalOpen,
    (open) => {
      if (open) {
        budgetDraft.value = props.project.estimatedBudgetValue ?? 0;
      }
    },
  );

  watch(
    () => props.isEditProjectOpen,
    (open) => {
      if (!open) return;
      editProjectError.value = null;
      editForm.value = {
        name: props.project.name,
        organisationId: props.project.organisationId,
        description: props.project.description,
        startDate: props.project.startDate,
        dueDate: props.project.dueDate ?? '',
        defaultUpliftMultiplier: props.project.defaultUpliftMultiplier ?? 1.6,
        color: props.project.color ?? '#3b82f6',
        isExternal: Boolean(props.project.isExternal),
        relationship: relationshipDraftFrom(props.project),
      };
    },
  );

  watch(
    () => props.isExpenseModalOpen,
    (open) => {
      if (!open) return;
      expenseError.value = null;
      expenseForm.value = {
        description: '',
        amount: 0,
        date: props.defaultToday,
        category: 'Software',
      };
    },
  );

  const submitBudget = async (): Promise<void> => {
    const ok = await props.onSaveBudget(Number(budgetDraft.value) || 0);
    if (ok) emit('closeBudgetModal');
  };

  const submitProjectEdit = async (): Promise<void> => {
    editProjectError.value = null;
    const res = await props.onSaveProject({
      ...editForm.value,
      defaultUpliftMultiplier: Number(editForm.value.defaultUpliftMultiplier) || 1.6,
    });
    if (res.ok) emit('closeEditProject');
    else if (res.error) editProjectError.value = res.error;
  };

  const submitExpense = async (): Promise<void> => {
    expenseError.value = null;
    const res = await props.onAddExpense({
      ...expenseForm.value,
      amount: Number(expenseForm.value.amount) || 0,
    });
    if (res.ok) emit('closeExpenseModal');
    else if (res.error) expenseError.value = res.error;
  };

  const applySuggestions = async (): Promise<void> => {
    const ok = await props.onApplyOptimization(props.suggestions);
    if (ok) emit('closeOptimizationModal');
  };
</script>
