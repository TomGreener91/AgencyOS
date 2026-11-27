<template>
  <AppModal
    :is-open="isOpen"
    :title="baseQuote ? `New Version (v${baseQuote.version + 1})` : 'Quote Builder'"
    max-width="max-w-6xl"
    :close-on-backdrop="!saving"
    @close="emit('close')"
  >
    <template #header-extra>
      <p class="mt-0.5 text-xs font-medium text-slate-600">
        {{
          baseQuote
            ? `Based on: ${baseQuote.description || 'Untitled Quote'}`
            : initialTemplate
              ? `Template: ${initialTemplate.name}`
              : 'Create a comprehensive cost estimate'
        }}
      </p>
    </template>

    <div class="space-y-8">
      <div
        v-if="formError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ formError }}
      </div>

      <!-- 1. General Info -->
      <section aria-label="Quote general settings" class="grid grid-cols-1 gap-4 md:grid-cols-4">
        <label :for="descId" class="block md:col-span-2">
          <span class="label-base">Quote Description</span>
          <input
            :id="descId"
            v-model="description"
            type="text"
            required
            placeholder="e.g. Phase 2 Production Scope"
            class="input-base"
          />
        </label>

        <label :for="quoteDateId" class="block">
          <span class="label-base">Effective Date</span>
          <input :id="quoteDateId" v-model="quoteDate" type="date" class="input-base" />
        </label>

        <label :for="contingencyId" class="block">
          <span class="label-base">Contingency %</span>
          <span class="relative block">
            <input
              :id="contingencyId"
              :value="contingencyPercent"
              type="number"
              min="0"
              max="100"
              step="1"
              class="input-base pe-8"
              @input="updateContingency"
            />
            <span
              class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500"
            >
              %
            </span>
          </span>
          <span class="mt-1 block text-xs text-slate-600">Applied to Labor Only</span>
        </label>
      </section>

      <!-- 2. Standard Resources -->
      <section aria-labelledby="std-resources-heading" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="std-resources-heading" class="text-base font-bold text-slate-900">
            Standard Resources
          </h3>
          <div class="flex items-center gap-4 text-xs font-semibold text-slate-700">
            <span>Total Hours: {{ baseStandardLaborHours }}h</span>
            <span>Base Total: £{{ calculated.baseLaborCost.toLocaleString() }}</span>
          </div>
        </div>

        <div
          v-for="section in sections"
          :key="section.id"
          class="overflow-hidden rounded-2xl border border-slate-200 bg-white"
        >
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3"
          >
            <label :for="`${sectionPrefixId}_${section.id}`" class="block min-w-[200px] flex-1">
              <span class="sr-only">Section name</span>
              <input
                :id="`${sectionPrefixId}_${section.id}`"
                v-model="section.name"
                type="text"
                placeholder="Section title"
                class="focus:border-primary rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-slate-900 outline-none focus:bg-white"
              />
            </label>

            <div class="flex items-center gap-2">
              <button
                type="button"
                class="btn-secondary px-3 py-1.5 text-xs"
                :disabled="roles.length === 0"
                @click="addItemToSection(section.id)"
              >
                <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Role</span>
              </button>

              <button
                v-if="sections.length > 1"
                type="button"
                :aria-label="`Delete section ${section.name}`"
                title="Delete Section"
                class="focus-visible:ring-danger rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                @click="removeSection(section.id)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-start text-sm">
              <thead
                class="border-b border-slate-100 bg-white text-xs font-semibold text-slate-600 uppercase"
              >
                <tr>
                  <th scope="col" class="px-4 py-2.5 text-start">Role &amp; Band</th>
                  <th scope="col" class="px-4 py-2.5 text-start">Person (Optional)</th>
                  <th scope="col" class="w-24 px-4 py-2.5 text-end">Hours</th>
                  <th scope="col" class="w-36 px-4 py-2.5 text-end">Rate (£)</th>
                  <th scope="col" class="w-28 px-4 py-2.5 text-end">Total</th>
                  <th scope="col" class="w-14 px-4 py-2.5 text-end">
                    <span class="sr-only">Remove row</span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-if="getSectionItems(section.id).length === 0">
                  <td colspan="6" class="p-6 text-center text-xs text-slate-600">
                    No roles added to this section.
                  </td>
                </tr>
                <tr v-for="item in getSectionItems(section.id)" :key="item.id">
                  <td class="px-4 py-2.5">
                    <label :for="`${itemPrefixId}_role_${item.id}`" class="block">
                      <span class="sr-only">Select role for line item</span>
                      <select
                        :id="`${itemPrefixId}_role_${item.id}`"
                        :value="item.roleId"
                        class="input-base py-1.5"
                        @change="updateStandardItemRole(item, $event)"
                      >
                        <option v-for="role in roles" :key="role.id" :value="role.id">
                          {{ role.roleName }} — {{ role.band }}
                        </option>
                      </select>
                    </label>
                  </td>
                  <td class="px-4 py-2.5">
                    <label :for="`${itemPrefixId}_staff_${item.id}`" class="block">
                      <span class="sr-only">Optional staff assignment</span>
                      <select
                        :id="`${itemPrefixId}_staff_${item.id}`"
                        v-model="item.staffId"
                        class="input-base py-1.5"
                      >
                        <option value="">N/A</option>
                        <option
                          v-for="member in getStaffForRole(item.roleName)"
                          :key="member.id"
                          :value="member.id"
                        >
                          {{ member.fullName }}
                        </option>
                      </select>
                    </label>
                  </td>
                  <td class="px-4 py-2.5">
                    <label :for="`${itemPrefixId}_hrs_${item.id}`" class="block">
                      <span class="sr-only">Hours</span>
                      <input
                        :id="`${itemPrefixId}_hrs_${item.id}`"
                        :value="item.hours"
                        type="number"
                        min="0"
                        step="1"
                        class="input-base py-1.5 text-end"
                        @input="updateStandardItemHours(item, $event)"
                      />
                    </label>
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex items-center justify-end gap-1">
                      <label :for="`${itemPrefixId}_rate_${item.id}`" class="block flex-1">
                        <span class="sr-only">Hourly rate</span>
                        <input
                          :id="`${itemPrefixId}_rate_${item.id}`"
                          :value="item.rate"
                          type="number"
                          min="0"
                          step="1"
                          class="input-base py-1.5 text-end"
                          @input="updateStandardItemRate(item, $event)"
                        />
                      </label>
                      <button
                        type="button"
                        aria-label="Reset rate to rate card"
                        title="Reset to Rate Card"
                        class="focus-visible:ring-primary rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:outline-none"
                        @click="resetStandardItemRate(item)"
                      >
                        <RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-end font-semibold text-slate-900">
                    £{{ item.total.toLocaleString() }}
                  </td>
                  <td class="px-4 py-2.5 text-end">
                    <button
                      type="button"
                      :aria-label="`Remove ${item.roleName}`"
                      title="Remove line item"
                      class="focus-visible:ring-danger rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                      @click="removeStandardItem(item.id)"
                    >
                      <Trash2 class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <button
          type="button"
          class="w-full rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          @click="addSection"
        >
          + Add New Section
        </button>
      </section>

      <!-- 3. Percentage-based Resources -->
      <section aria-labelledby="pct-resources-heading" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="pct-resources-heading" class="text-base font-bold text-slate-900">
              Percentage-based Resources
            </h3>
            <p class="text-xs text-slate-600">
              Roles calculated as a percentage of the {{ baseStandardLaborHours }} standard hours
              (rounded to nearest 0.25).
            </p>
          </div>
          <button
            type="button"
            class="btn-secondary px-3 py-1.5 text-xs"
            :disabled="roles.length === 0"
            @click="addPercentageItem"
          >
            <Plus class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Resource</span>
          </button>
        </div>

        <div class="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div class="overflow-x-auto">
            <table class="w-full text-start text-sm">
              <thead
                class="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
              >
                <tr>
                  <th scope="col" class="px-4 py-2.5 text-start">Role &amp; Band</th>
                  <th scope="col" class="px-4 py-2.5 text-start">Person (Optional)</th>
                  <th scope="col" class="w-28 px-4 py-2.5 text-end">Allocation %</th>
                  <th scope="col" class="w-24 px-4 py-2.5 text-end">Calc. Hours</th>
                  <th scope="col" class="w-36 px-4 py-2.5 text-end">Rate (£)</th>
                  <th scope="col" class="w-28 px-4 py-2.5 text-end">Total</th>
                  <th scope="col" class="w-14 px-4 py-2.5 text-end">
                    <span class="sr-only">Remove row</span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-if="percentageItems.length === 0">
                  <td colspan="7" class="p-6 text-center text-xs text-slate-600">
                    No percentage-based resources added.
                  </td>
                </tr>
                <tr v-for="pItem in percentageItems" :key="pItem.id">
                  <td class="px-4 py-2.5">
                    <label :for="`${pctPrefixId}_role_${pItem.id}`" class="block">
                      <span class="sr-only">Select percentage role</span>
                      <select
                        :id="`${pctPrefixId}_role_${pItem.id}`"
                        :value="pItem.roleId"
                        class="input-base py-1.5"
                        @change="updatePercentageItemRole(pItem, $event)"
                      >
                        <option v-for="role in roles" :key="role.id" :value="role.id">
                          {{ role.roleName }} — {{ role.band }}
                        </option>
                      </select>
                    </label>
                  </td>
                  <td class="px-4 py-2.5">
                    <label :for="`${pctPrefixId}_staff_${pItem.id}`" class="block">
                      <span class="sr-only">Optional staff assignment</span>
                      <select
                        :id="`${pctPrefixId}_staff_${pItem.id}`"
                        v-model="pItem.staffId"
                        class="input-base py-1.5"
                      >
                        <option value="">N/A</option>
                        <option
                          v-for="member in getStaffForRole(pItem.roleName)"
                          :key="member.id"
                          :value="member.id"
                        >
                          {{ member.fullName }}
                        </option>
                      </select>
                    </label>
                  </td>
                  <td class="px-4 py-2.5">
                    <label :for="`${pctPrefixId}_pct_${pItem.id}`" class="block">
                      <span class="sr-only">Allocation percentage</span>
                      <select
                        :id="`${pctPrefixId}_pct_${pItem.id}`"
                        v-model.number="pItem.percentage"
                        class="input-base py-1.5 text-end"
                      >
                        <option v-for="pct in PERCENTAGE_OPTIONS" :key="pct" :value="pct">
                          {{ pct }}%
                        </option>
                      </select>
                    </label>
                  </td>
                  <td class="px-4 py-2.5 text-end font-medium text-slate-700">
                    {{ calcPercentageHours(pItem.percentage) }}h
                  </td>
                  <td class="px-4 py-2.5">
                    <div class="flex items-center justify-end gap-1">
                      <label :for="`${pctPrefixId}_rate_${pItem.id}`" class="block flex-1">
                        <span class="sr-only">Hourly rate</span>
                        <input
                          :id="`${pctPrefixId}_rate_${pItem.id}`"
                          :value="pItem.rate"
                          type="number"
                          min="0"
                          step="1"
                          class="input-base py-1.5 text-end"
                          @input="updatePercentageItemRate(pItem, $event)"
                        />
                      </label>
                      <button
                        type="button"
                        aria-label="Reset rate to rate card"
                        title="Reset to Rate Card"
                        class="focus-visible:ring-primary rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:outline-none"
                        @click="resetPercentageItemRate(pItem)"
                      >
                        <RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                  <td class="px-4 py-2.5 text-end font-semibold text-slate-900">
                    £{{
                      roundCurrency(
                        calcPercentageHours(pItem.percentage) * pItem.rate,
                      ).toLocaleString()
                    }}
                  </td>
                  <td class="px-4 py-2.5 text-end">
                    <button
                      type="button"
                      :aria-label="`Remove ${pItem.roleName}`"
                      title="Remove percentage resource"
                      class="focus-visible:ring-danger rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                      @click="removePercentageItem(pItem.id)"
                    >
                      <Trash2 class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 4. Expenses & Summary Split -->
      <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div class="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-bold text-slate-900">Expenses &amp; Costs</h3>
            <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="addExpense">
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Expense</span>
            </button>
          </div>

          <p v-if="expenses.length === 0" class="py-4 text-center text-xs text-slate-600 italic">
            No additional expenses.
          </p>

          <div v-else class="space-y-2.5">
            <div v-for="exp in expenses" :key="exp.id" class="flex items-center gap-2">
              <label :for="`${expPrefixId}_desc_${exp.id}`" class="block flex-1">
                <span class="sr-only">Expense description</span>
                <input
                  :id="`${expPrefixId}_desc_${exp.id}`"
                  v-model="exp.description"
                  type="text"
                  placeholder="Expense description"
                  class="input-base py-2"
                />
              </label>

              <label :for="`${expPrefixId}_amt_${exp.id}`" class="relative block w-32">
                <span class="sr-only">Expense amount in pounds</span>
                <span
                  class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500"
                >
                  £
                </span>
                <input
                  :id="`${expPrefixId}_amt_${exp.id}`"
                  :value="exp.amount"
                  type="number"
                  min="0"
                  step="1"
                  class="input-base py-2 ps-7 text-end"
                  @input="updateExpenseAmount(exp, $event)"
                />
              </label>

              <button
                type="button"
                aria-label="Remove expense"
                class="focus-visible:ring-danger rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                @click="removeExpense(exp.id)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div class="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <div class="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 class="text-base font-bold text-slate-900">Quote Summary</h3>
              <p class="text-xs text-slate-600">Defined in Project Settings</p>
            </div>
            <AppBadge variant="info">Uplift × {{ upliftMultiplier }}</AppBadge>
          </div>

          <dl class="space-y-2 text-sm">
            <div class="flex justify-between">
              <dt class="text-slate-600">Standard Labor</dt>
              <dd class="font-semibold text-slate-900">
                £{{ calculated.baseLaborCost.toLocaleString() }}
              </dd>
            </div>
            <div v-if="calculated.percentageLaborCost > 0" class="flex justify-between">
              <dt class="text-slate-600">Percentage-based Resources</dt>
              <dd class="font-semibold text-slate-900">
                £{{ calculated.percentageLaborCost.toLocaleString() }}
              </dd>
            </div>
            <div class="flex justify-between border-t border-slate-200 pt-2">
              <dt class="font-medium text-slate-700">Total Base Labor</dt>
              <dd class="font-bold text-slate-900">
                £{{ calculated.totalLaborCost.toLocaleString() }}
              </dd>
            </div>
            <div class="flex justify-between">
              <dt class="font-medium text-slate-700">Uplifted Labor ({{ upliftMultiplier }}x)</dt>
              <dd class="font-bold text-slate-900">
                £{{ calculated.upliftedLaborCost.toLocaleString() }}
              </dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-slate-600">Contingency ({{ contingencyPercent }}%)</dt>
              <dd class="font-semibold text-slate-900">
                £{{ calculated.contingencyAmount.toLocaleString() }}
              </dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-slate-600">Expenses</dt>
              <dd class="font-semibold text-slate-900">
                £{{ calculated.totalExpenses.toLocaleString() }}
              </dd>
            </div>
            <div
              v-if="isExternal"
              class="flex items-center justify-between rounded-lg bg-blue-50 px-2.5 py-1.5 text-blue-900"
            >
              <dt class="flex items-center gap-1.5 font-semibold">
                <Globe class="h-3.5 w-3.5" aria-hidden="true" />
                <span>External Levy (8%)</span>
              </dt>
              <dd class="font-bold">£{{ calculated.externalLevyAmount.toLocaleString() }}</dd>
            </div>
            <div
              class="flex justify-between border-t-2 border-slate-300 pt-3 text-base font-black text-slate-900"
            >
              <dt>Total Estimate</dt>
              <dd>£{{ calculated.totalAmount.toLocaleString() }}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="saving" @click="emit('close')">
          Cancel
        </button>
        <button type="button" class="btn-primary" :disabled="saving" @click="handleSaveQuote">
          <AppLoader v-if="saving" :size="16" label="Saving quote" color-class="text-white" />
          <Calculator v-else class="h-4 w-4" aria-hidden="true" />
          <span>{{ baseQuote ? 'Save New Version' : 'Save Quote' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Calculator, Globe, Plus, RotateCcw, Trash2 } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { dataService } from '@/services/data.service';
  import { useToastStore } from '@/stores/toast.store';
  import type {
    Quote,
    QuoteExpense,
    QuoteLineItem,
    QuotePercentageItem,
    QuoteSection,
    QuoteTemplate,
    Staff,
    StaffRole,
  } from '@/types';
  import { formatDateKey } from '@/utils/date';
  import { createEntityId } from '@/utils/id';
  import { logger } from '@/utils/logger';
  import { calculateQuoteValues, roundCurrency, roundToQuarter } from '@/utils/project';

  const props = defineProps<{
    isOpen: boolean;
    projectId: string;
    baseQuote?: Quote | null;
    initialTemplate?: QuoteTemplate | null;
    defaultUplift?: number;
    isExternal?: boolean;
    onSave: (quote: Quote) => Promise<void>;
  }>();

  const emit = defineEmits<{
    close: [];
  }>();

  const PERCENTAGE_OPTIONS = [5, 10, 15, 20, 25, 30];
  const DEFAULT_PERCENTAGE_ROLES = [
    { roleName: 'Project Manager', pct: 10 },
    { roleName: 'Account Manager', pct: 10 },
    { roleName: 'Associate Project Director', pct: 5 },
    { roleName: 'Project Director', pct: 5 },
  ];

  const toastStore = useToastStore();

  const descId = useId();
  const quoteDateId = useId();
  const contingencyId = useId();
  const sectionPrefixId = useId();
  const itemPrefixId = useId();
  const pctPrefixId = useId();
  const expPrefixId = useId();

  const roles = ref<StaffRole[]>([]);
  const staff = ref<Staff[]>([]);
  const description = ref('');
  const quoteDate = ref(formatDateKey(new Date()));
  const contingencyPercent = ref(5);
  const sections = ref<QuoteSection[]>([]);
  const items = ref<QuoteLineItem[]>([]);
  const percentageItems = ref<QuotePercentageItem[]>([]);
  const expenses = ref<QuoteExpense[]>([]);
  const saving = ref(false);
  const formError = ref<string | null>(null);
  const hasInitializedDefaults = ref(false);
  let rolesLoadSeq = 0;

  const upliftMultiplier = computed(() =>
    props.baseQuote ? props.baseQuote.config.upliftMultiplier : (props.defaultUplift ?? 1.6),
  );

  const baseStandardLaborHours = computed(() =>
    items.value.reduce((sum, item) => sum + (Number(item.hours) || 0), 0),
  );

  const calculated = computed(() => {
    const draftQuote: Quote = {
      id: 'preview',
      quoteGroupId: 'preview',
      projectId: props.projectId,
      version: 1,
      description: description.value,
      status: 'Draft',
      dateCreated: formatDateKey(new Date()),
      sections: sections.value,
      items: items.value,
      percentageItems: percentageItems.value,
      expenses: expenses.value,
      config: {
        upliftMultiplier: upliftMultiplier.value,
        contingencyPercent: contingencyPercent.value,
        quoteDate: quoteDate.value,
      },
      externalLevyPercent: props.isExternal ? 8 : 0,
    };
    return calculateQuoteValues(draftQuote);
  });

  const initializeBuilderState = (): void => {
    formError.value = null;
    hasInitializedDefaults.value = false;

    if (props.baseQuote) {
      description.value = props.baseQuote.description;
      quoteDate.value = props.baseQuote.config.quoteDate || formatDateKey(new Date());
      contingencyPercent.value = props.baseQuote.config.contingencyPercent ?? 5;

      const secIdMap = new Map<string, string>();
      const sourceSecs =
        props.baseQuote.sections && props.baseQuote.sections.length > 0
          ? props.baseQuote.sections
          : [{ id: 'sec_default', name: 'Production' }];

      sections.value = sourceSecs.map((s) => {
        const newId = createEntityId('sec');
        secIdMap.set(s.id, newId);
        return { id: newId, name: s.name };
      });
      const fallbackSectionId = sections.value[0]?.id ?? '';

      items.value = props.baseQuote.items.map((item) => ({
        ...item,
        id: createEntityId('qi'),
        sectionId: (item.sectionId && secIdMap.get(item.sectionId)) || fallbackSectionId,
      }));
      percentageItems.value = props.baseQuote.percentageItems.map((pItem) => ({
        ...pItem,
        id: createEntityId('qpi'),
      }));
      expenses.value = props.baseQuote.expenses.map((exp) => ({
        ...exp,
        id: createEntityId('exp'),
      }));
      hasInitializedDefaults.value = true;
      return;
    }

    if (props.initialTemplate) {
      description.value = props.initialTemplate.name;
      quoteDate.value = formatDateKey(new Date());
      contingencyPercent.value = props.initialTemplate.defaultContingencyPercent ?? 5;

      const secIdMap = new Map<string, string>();
      const sourceSecs =
        props.initialTemplate.sections && props.initialTemplate.sections.length > 0
          ? props.initialTemplate.sections
          : [{ id: 'sec_default', name: 'Production' }];

      sections.value = sourceSecs.map((s) => {
        const newId = createEntityId('sec');
        secIdMap.set(s.id, newId);
        return { id: newId, name: s.name };
      });
      const fallbackSectionId = sections.value[0]?.id ?? '';

      items.value = props.initialTemplate.items.map((item) => ({
        ...item,
        id: createEntityId('qi'),
        sectionId: (item.sectionId && secIdMap.get(item.sectionId)) || fallbackSectionId,
      }));
      percentageItems.value = props.initialTemplate.percentageItems.map((pItem) => ({
        ...pItem,
        id: createEntityId('qpi'),
      }));
      expenses.value = props.initialTemplate.expenses.map((exp) => ({
        ...exp,
        id: createEntityId('exp'),
      }));
      hasInitializedDefaults.value = true;
      return;
    }

    description.value = '';
    quoteDate.value = formatDateKey(new Date());
    contingencyPercent.value = 5;
    sections.value = [{ id: createEntityId('sec'), name: 'Production' }];
    items.value = [];
    percentageItems.value = [];
    expenses.value = [];
  };

  const loadRolesAndStaff = async (effectiveDate: string): Promise<void> => {
    const seq = ++rolesLoadSeq;
    try {
      const [loadedRoles, loadedStaff] = await Promise.all([
        dataService.getRoles(effectiveDate),
        dataService.getStaff(),
      ]);
      if (seq !== rolesLoadSeq) return;

      roles.value = loadedRoles.sort((a, b) => a.roleName.localeCompare(b.roleName));
      staff.value = loadedStaff.filter((s) => !s.archived);

      if (!hasInitializedDefaults.value && !props.baseQuote && !props.initialTemplate) {
        const seededPctItems: QuotePercentageItem[] = [];
        for (const def of DEFAULT_PERCENTAGE_ROLES) {
          const match = roles.value.find(
            (r) => r.roleName.toLowerCase() === def.roleName.toLowerCase(),
          );
          if (match) {
            seededPctItems.push({
              id: createEntityId('qpi'),
              roleId: match.id,
              roleName: match.roleName,
              band: match.band,
              percentage: def.pct,
              rate: match.hourlyRate,
            });
          }
        }
        percentageItems.value = seededPctItems;
        hasInitializedDefaults.value = true;
      }
    } catch (err: unknown) {
      if (seq !== rolesLoadSeq) return;
      logger.error('Failed to load quote roles and staff:', err);
      toastStore.error('Unable to load role rate cards.');
    }
  };

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      initializeBuilderState();
      void loadRolesAndStaff(quoteDate.value);
    },
    { immediate: true },
  );

  watch(quoteDate, (nextDate) => {
    if (!props.isOpen || !nextDate) return;
    void loadRolesAndStaff(nextDate);
  });

  const getSectionItems = (sectionId: string): QuoteLineItem[] =>
    items.value.filter((item) => item.sectionId === sectionId);

  const getStaffForRole = (roleName: string): Staff[] =>
    staff.value.filter((s) => s.jobTitle === roleName);

  const calcPercentageHours = (pct: number): number =>
    roundToQuarter(baseStandardLaborHours.value * ((Number(pct) || 0) / 100));

  const updateContingency = (event: Event): void => {
    const raw = parseFloat((event.target as HTMLInputElement).value);
    contingencyPercent.value = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
  };

  const addSection = (): void => {
    sections.value = [
      ...sections.value,
      { id: createEntityId('sec'), name: `Phase ${sections.value.length + 1}` },
    ];
  };

  const removeSection = (sectionId: string): void => {
    if (sections.value.length <= 1) return;
    sections.value = sections.value.filter((s) => s.id !== sectionId);
    items.value = items.value.filter((item) => item.sectionId !== sectionId);
  };

  const addItemToSection = (sectionId: string): void => {
    const defaultRole = roles.value[0];
    if (!defaultRole) return;
    items.value = [
      ...items.value,
      {
        id: createEntityId('qi'),
        roleId: defaultRole.id,
        roleName: defaultRole.roleName,
        band: defaultRole.band,
        staffId: '',
        hours: 8,
        rate: defaultRole.hourlyRate,
        total: roundCurrency(8 * defaultRole.hourlyRate),
        sectionId,
      },
    ];
  };

  const updateStandardItemRole = (item: QuoteLineItem, event: Event): void => {
    const nextRoleId = (event.target as HTMLSelectElement).value;
    const role = roles.value.find((r) => r.id === nextRoleId);
    if (!role) return;
    item.roleId = role.id;
    item.roleName = role.roleName;
    item.band = role.band;
    item.rate = role.hourlyRate;
    item.total = roundCurrency(item.hours * role.hourlyRate);
    if (item.staffId) {
      const assigned = staff.value.find((s) => s.id === item.staffId);
      if (!assigned || assigned.jobTitle !== role.roleName) {
        item.staffId = '';
      }
    }
  };

  const updateStandardItemHours = (item: QuoteLineItem, event: Event): void => {
    const parsed = parseFloat((event.target as HTMLInputElement).value);
    item.hours = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    item.total = roundCurrency(item.hours * item.rate);
  };

  const updateStandardItemRate = (item: QuoteLineItem, event: Event): void => {
    const parsed = parseFloat((event.target as HTMLInputElement).value);
    item.rate = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    item.total = roundCurrency(item.hours * item.rate);
  };

  const resetStandardItemRate = (item: QuoteLineItem): void => {
    const role = roles.value.find((r) => r.id === item.roleId);
    if (!role) return;
    item.rate = role.hourlyRate;
    item.total = roundCurrency(item.hours * role.hourlyRate);
  };

  const removeStandardItem = (id: string): void => {
    items.value = items.value.filter((item) => item.id !== id);
  };

  const addPercentageItem = (): void => {
    const defaultRole =
      roles.value.find((r) => r.roleName.toLowerCase().includes('manager')) ?? roles.value[0];
    if (!defaultRole) return;
    percentageItems.value = [
      ...percentageItems.value,
      {
        id: createEntityId('qpi'),
        roleId: defaultRole.id,
        roleName: defaultRole.roleName,
        band: defaultRole.band,
        staffId: '',
        percentage: 10,
        rate: defaultRole.hourlyRate,
      },
    ];
  };

  const updatePercentageItemRole = (item: QuotePercentageItem, event: Event): void => {
    const nextRoleId = (event.target as HTMLSelectElement).value;
    const role = roles.value.find((r) => r.id === nextRoleId);
    if (!role) return;
    item.roleId = role.id;
    item.roleName = role.roleName;
    item.band = role.band;
    item.rate = role.hourlyRate;
    if (item.staffId) {
      const assigned = staff.value.find((s) => s.id === item.staffId);
      if (!assigned || assigned.jobTitle !== role.roleName) {
        item.staffId = '';
      }
    }
  };

  const updatePercentageItemRate = (item: QuotePercentageItem, event: Event): void => {
    const parsed = parseFloat((event.target as HTMLInputElement).value);
    item.rate = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };

  const resetPercentageItemRate = (item: QuotePercentageItem): void => {
    const role = roles.value.find((r) => r.id === item.roleId);
    if (!role) return;
    item.rate = role.hourlyRate;
  };

  const removePercentageItem = (id: string): void => {
    percentageItems.value = percentageItems.value.filter((item) => item.id !== id);
  };

  const addExpense = (): void => {
    expenses.value = [...expenses.value, { id: createEntityId('exp'), description: '', amount: 0 }];
  };

  const updateExpenseAmount = (exp: QuoteExpense, event: Event): void => {
    const parsed = parseFloat((event.target as HTMLInputElement).value);
    exp.amount = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };

  const removeExpense = (id: string): void => {
    expenses.value = expenses.value.filter((exp) => exp.id !== id);
  };

  const handleSaveQuote = async (): Promise<void> => {
    if (saving.value) return;
    const trimmedDesc = description.value.trim();
    if (!trimmedDesc) {
      formError.value = 'Please enter a quote description.';
      return;
    }
    if (items.value.length === 0 && expenses.value.length === 0) {
      formError.value = 'Add at least one labor line item or expense before saving.';
      return;
    }

    formError.value = null;
    saving.value = true;

    try {
      const quoteToSave: Quote = {
        id: createEntityId('qt'),
        quoteGroupId: props.baseQuote?.quoteGroupId ?? createEntityId('qg'),
        projectId: props.projectId,
        version: props.baseQuote ? props.baseQuote.version + 1 : 1,
        description: trimmedDesc,
        status: 'Draft',
        dateCreated: formatDateKey(new Date()),
        sections: sections.value.map((s) => ({ ...s, name: s.name.trim() || 'Section' })),
        items: items.value.map((item) => ({
          ...item,
          staffId: item.staffId || undefined,
          total: roundCurrency(item.hours * item.rate),
        })),
        percentageItems: percentageItems.value.map((pItem) => ({
          ...pItem,
          staffId: pItem.staffId || undefined,
        })),
        expenses: expenses.value.map((exp) => ({
          ...exp,
          description: exp.description.trim() || 'Expense',
        })),
        config: {
          upliftMultiplier: upliftMultiplier.value,
          contingencyPercent: contingencyPercent.value,
          quoteDate: quoteDate.value,
        },
        externalLevyPercent: props.isExternal ? 8 : 0,
      };

      await props.onSave(quoteToSave);
      emit('close');
    } catch (err: unknown) {
      logger.error('Failed to save quote:', err);
      formError.value = 'Unable to save quote. Please try again.';
    } finally {
      saving.value = false;
    }
  };
</script>
