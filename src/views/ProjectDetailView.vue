<template>
  <AppLoadingScreen v-if="loading" message="Loading project workspace..." />

  <AppPageLayout v-else-if="!project">
    <div class="card-surface p-8 text-center">
      <p class="mb-4 text-sm font-medium text-slate-600">Project not found.</p>
      <RouterLink :to="{ name: 'projects' }" class="btn-secondary inline-flex">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        <span>Back to Projects</span>
      </RouterLink>
    </div>
  </AppPageLayout>

  <AppPageLayout v-else>
    <template #header>
      <div class="mb-4">
        <RouterLink
          :to="{ name: 'projects' }"
          class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to Projects</span>
        </RouterLink>
      </div>

      <div
        class="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center"
      >
        <div class="min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center gap-3">
            <span
              class="h-3.5 w-3.5 shrink-0 rounded-full"
              :style="{ backgroundColor: project.color || '#3b82f6' }"
              aria-hidden="true"
            />
            <h1 class="truncate">{{ project.name }}</h1>
            <button
              v-if="canEditProject"
              type="button"
              aria-label="Edit project details"
              title="Edit Project Details"
              class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
              @click="isEditProjectOpen = true"
            >
              <Edit2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <p class="text-sm text-slate-600">
            {{ organisation?.name ?? 'Unknown Organisation' }}
            <span v-if="project.description"> • {{ project.description }}</span>
          </p>

          <ProjectRelationshipSummary
            v-if="canViewCrm"
            class="pt-1"
            :project="project"
            :link-people="canViewCrm"
          />

          <div
            v-if="project.isExternal"
            class="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800"
          >
            <Globe class="h-3.5 w-3.5" aria-hidden="true" />
            <span>External Project (8% Levy Applied)</span>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-3">
          <span
            class="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-800"
          >
            <span
              class="h-2 w-2 rounded-full"
              :class="
                project.status === 'Active'
                  ? 'bg-emerald-500'
                  : project.status === 'Closed'
                    ? 'bg-slate-400'
                    : 'bg-blue-500'
              "
              aria-hidden="true"
            />
            <span>{{ project.status }}</span>
          </span>
        </div>
      </div>
    </template>

    <!-- Workflow Stepper -->
    <AppCard>
      <nav aria-label="Project workflow stages" class="relative flex items-center justify-between">
        <div class="absolute inset-x-6 top-4 h-0.5 bg-slate-200" aria-hidden="true" />
        <button
          v-for="(stage, idx) in STAGES"
          :key="stage"
          type="button"
          :disabled="!canManageProject || processing"
          :aria-current="project.status === stage ? 'step' : undefined"
          class="focus-visible:ring-primary relative z-10 flex flex-col items-center gap-2 rounded-lg px-2 py-1 focus-visible:ring-2 focus-visible:outline-none disabled:cursor-default"
          @click="selectStage(stage)"
        >
          <span
            class="flex h-8 w-8 items-center justify-center rounded-full border-2 bg-white transition-all"
            :class="
              currentStageIndex > idx
                ? 'border-blue-600 text-blue-600'
                : currentStageIndex === idx
                  ? 'border-blue-600 text-blue-600 ring-4 ring-blue-100'
                  : 'border-slate-300 text-slate-400'
            "
          >
            <CheckCircle2 v-if="currentStageIndex > idx" class="h-4 w-4" aria-hidden="true" />
            <Circle v-else class="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span
            class="text-xs font-bold"
            :class="currentStageIndex >= idx ? 'text-slate-900' : 'text-slate-500'"
          >
            {{ stage }}
          </span>
        </button>
      </nav>
    </AppCard>

    <!-- Top KPI Cards -->
    <div v-if="project.status !== 'Closed'" class="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <AppCard no-padding class="p-4">
        <div class="flex items-center gap-2 text-xs font-bold text-slate-600 uppercase">
          <Calendar class="h-4 w-4 text-blue-600" aria-hidden="true" />
          <span>Timeline</span>
        </div>
        <p class="mt-2 text-sm font-bold text-slate-900">
          {{ formatDisplayDate(project.startDate) }} —
          {{ project.dueDate ? formatDisplayDate(project.dueDate) : 'TBD' }}
        </p>
      </AppCard>

      <AppCard
        v-if="['Lead', 'Quoting', 'With Client'].includes(project.status)"
        no-padding
        class="border-dashed bg-slate-50 p-4"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2 text-xs font-bold text-slate-600 uppercase">
            <PoundSterling class="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span>Estimated Budget</span>
          </div>
          <button
            v-if="canEditProject"
            type="button"
            aria-label="Edit estimated budget"
            title="Edit Estimated Budget"
            class="focus-visible:ring-primary rounded p-1 text-slate-500 hover:bg-white hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
            @click="isBudgetModalOpen = true"
          >
            <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <p class="mt-2 text-xl font-black text-slate-900">
          £{{ (project.estimatedBudgetValue ?? 0).toLocaleString() }}
        </p>
      </AppCard>

      <AppCard
        v-if="['Quoting', 'With Client', 'Active'].includes(project.status)"
        no-padding
        class="border-emerald-200 bg-emerald-50/70 p-4"
      >
        <div class="flex items-center gap-2 text-xs font-bold text-emerald-800 uppercase">
          <Lock class="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>Approved Budget</span>
        </div>
        <p class="mt-2 text-xl font-black text-emerald-950">
          £{{ Math.round(approvedBudget).toLocaleString() }}
        </p>
      </AppCard>
    </div>

    <div class="flex justify-end">
      <button
        type="button"
        :aria-pressed="showAllSections"
        class="btn-secondary px-3 py-1.5 text-xs"
        @click="showAllSections = !showAllSections"
      >
        {{ showAllSections ? 'Hide Irrelevant Sections' : 'Show All Sections' }}
      </button>
    </div>

    <!-- 1. Briefing Section -->
    <AppCard v-if="showAllSections || project.status === 'Lead'" title="Project Briefing">
      <label :for="briefingNotesId" class="block">
        <span class="label-base">Briefing Notes &amp; Objectives</span>
        <textarea
          :id="briefingNotesId"
          v-model="briefingNotesDraft"
          rows="4"
          :readonly="!canEditNotesAndExpenses"
          placeholder="Outline client requirements, deliverables, and initial context..."
          class="input-base"
          @blur="saveNotes('briefing', briefingNotesDraft)"
        />
      </label>
    </AppCard>

    <!-- 2. Quoting Section -->
    <AppCard
      v-if="showAllSections || project.status === 'Quoting' || project.status === 'With Client'"
      title="Quotes &amp; Estimates"
    >
      <template v-if="canCreateQuote" #action>
        <button type="button" class="btn-primary" @click="isTemplateModalOpen = true">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>New Quote</span>
        </button>
      </template>

      <div v-if="quoteGroups.length === 0" class="py-8 text-center text-slate-600">
        <FileText class="mx-auto mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
        <p class="text-sm font-medium">No quotes created yet.</p>
      </div>

      <div v-else class="space-y-4">
        <div
          v-for="group in quoteGroups"
          :key="group.quoteGroupId"
          class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-bold text-slate-900">
                  {{ group.latest.description || 'Untitled Quote' }}
                </h3>
                <AppBadge variant="info">v{{ group.latest.version }}</AppBadge>
              </div>
              <p class="mt-0.5 text-xs text-slate-600">Created: {{ group.latest.dateCreated }}</p>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <span class="text-base font-black text-slate-900">
                £{{ Math.round(calculateQuoteValues(group.latest).totalAmount).toLocaleString() }}
              </span>

              <RouterLink
                :to="{ name: 'quote-review', params: { quoteId: group.latest.id } }"
                class="btn-secondary px-3 py-1.5 text-xs"
              >
                <Eye class="h-3.5 w-3.5" aria-hidden="true" />
                <span>Review</span>
              </RouterLink>

              <AppSelect
                :id="`${quoteStatusPrefixId}_${group.latest.id}`"
                :aria-label="`Quote status for ${group.latest.description}`"
                :model-value="group.latest.status"
                :disabled="!canApproveQuote || processing"
                :options="QUOTE_STATUS_OPTIONS"
                :select-class="quoteStatusSelectClass(group.latest.status)"
                @update:model-value="(v) => handleQuoteStatusChange(group.latest, v)"
              />

              <div class="flex items-center gap-1 border-s border-slate-200 ps-2">
                <button
                  v-if="canCreateQuote"
                  type="button"
                  :aria-label="`Create new version of ${group.latest.description}`"
                  title="Create New Version"
                  class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                  @click="openNewVersionBuilder(group.latest)"
                >
                  <Copy class="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  v-if="group.history.length > 0"
                  type="button"
                  :aria-expanded="Boolean(expandedHistory[group.quoteGroupId])"
                  :aria-label="`Toggle version history for ${group.latest.description}`"
                  title="View History"
                  class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900 focus-visible:ring-2 focus-visible:outline-none"
                  @click="toggleHistory(group.quoteGroupId)"
                >
                  <History class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div
            v-if="expandedHistory[group.quoteGroupId] && group.history.length > 0"
            class="mt-3 space-y-2 border-t border-slate-200 ps-4 pt-3"
          >
            <div
              v-for="ver in group.history"
              :key="ver.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs"
            >
              <span class="font-semibold text-slate-700">
                v{{ ver.version }} • {{ ver.dateCreated }}
              </span>
              <div class="flex items-center gap-3">
                <span class="font-bold text-slate-900">
                  £{{ Math.round(calculateQuoteValues(ver).totalAmount).toLocaleString() }}
                </span>
                <AppBadge :variant="ver.status === 'Approved' ? 'success' : 'neutral'">
                  {{ ver.status }}
                </AppBadge>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppCard>

    <!-- 3. Active Tracking Section -->
    <template v-if="showAllSections || project.status === 'Active'">
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <!-- Financial Performance -->
        <AppCard v-if="canViewFinancials" title="Financial Performance">
          <div class="space-y-5">
            <div class="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p class="flex items-center gap-1.5 text-xs font-bold text-slate-600 uppercase">
                  <Lock
                    v-if="approvedBudget > 0"
                    class="h-3.5 w-3.5 text-emerald-700"
                    aria-hidden="true"
                  />
                  <Edit2 v-else class="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>
                    {{ approvedBudget > 0 ? 'Approved Budget' : 'Estimated Budget (Draft)' }}
                  </span>
                </p>
                <p class="mt-1 text-2xl font-black text-slate-900">
                  £{{ Math.round(budgetToTrackAgainst).toLocaleString() }}
                </p>
              </div>

              <div class="text-end">
                <p class="text-xs font-bold text-slate-600 uppercase">
                  {{ financials.isOverBudget ? 'Over Budget' : 'Remaining' }}
                </p>
                <div class="mt-1 flex items-center justify-end gap-2">
                  <span
                    class="text-2xl font-black"
                    :class="financials.isOverBudget ? 'text-red-700' : 'text-emerald-700'"
                  >
                    {{ financials.isOverBudget ? '-' : '' }}£{{
                      Math.round(Math.abs(financials.budgetVariance)).toLocaleString()
                    }}
                  </span>
                  <button
                    v-if="
                      canManageResources &&
                      !financials.isOverBudget &&
                      financials.budgetVariance > 0
                    "
                    type="button"
                    aria-label="AI Budget Optimization: distribute remaining funds"
                    title="AI Budget Optimization: Distribute remaining funds"
                    class="focus-visible:ring-primary rounded-lg bg-indigo-50 p-1.5 text-indigo-700 hover:bg-indigo-100 focus-visible:ring-2 focus-visible:outline-none"
                    @click="openOptimizationModal"
                  >
                    <Sparkles class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <!-- 5-Segment Stacked Progress Bar -->
            <div class="space-y-2">
              <div
                role="progressbar"
                :aria-valuenow="Math.round(financials.projectedTotal)"
                aria-valuemin="0"
                :aria-valuemax="Math.max(1, Math.round(budgetToTrackAgainst))"
                aria-label="Project budget utilization breakdown"
                class="flex h-4 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  v-if="segmentPct.levy > 0"
                  class="h-full bg-indigo-500"
                  :style="{ width: `${segmentPct.levy}%` }"
                  title="External Levy"
                />
                <div
                  v-if="segmentPct.expenses > 0"
                  class="h-full bg-rose-500"
                  :style="{ width: `${segmentPct.expenses}%` }"
                  title="Expenses"
                />
                <div
                  v-if="segmentPct.actualLabor > 0"
                  class="h-full bg-blue-600"
                  :style="{ width: `${segmentPct.actualLabor}%` }"
                  title="Actual Labor"
                />
                <div
                  v-if="segmentPct.committed > 0"
                  class="h-full bg-blue-300"
                  :style="{ width: `${segmentPct.committed}%` }"
                  title="Committed Labor"
                />
                <div
                  v-if="segmentPct.tentative > 0"
                  class="h-full bg-amber-300"
                  :style="{ width: `${segmentPct.tentative}%` }"
                  title="Tentative Labor"
                />
              </div>

              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
                <span v-if="financials.levy > 0" class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full bg-indigo-500" aria-hidden="true" />
                  <span>Levy (8%)</span>
                </span>
                <span v-if="financials.expenses > 0" class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden="true" />
                  <span>Expenses</span>
                </span>
                <span class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />
                  <span>Labor</span>
                </span>
                <span class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full bg-blue-300" aria-hidden="true" />
                  <span>Committed</span>
                </span>
                <span class="flex items-center gap-1.5">
                  <span class="h-2.5 w-2.5 rounded-full bg-amber-300" aria-hidden="true" />
                  <span>Tentative</span>
                </span>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 md:grid-cols-3">
              <div class="rounded-xl bg-slate-50 p-3">
                <p class="text-xs font-medium text-slate-600">Actual Labor</p>
                <p class="mt-0.5 text-sm font-bold text-slate-900">
                  £{{ Math.round(financials.actualLabor).toLocaleString() }}
                </p>
              </div>
              <div class="rounded-xl bg-slate-50 p-3">
                <p class="text-xs font-medium text-slate-600">External Levy</p>
                <p class="mt-0.5 text-sm font-bold text-slate-900">
                  £{{ Math.round(financials.levy).toLocaleString() }}
                </p>
              </div>
              <div class="rounded-xl bg-slate-50 p-3">
                <p class="text-xs font-medium text-slate-600">Expenses</p>
                <p class="mt-0.5 text-sm font-bold text-slate-900">
                  £{{ Math.round(financials.expenses).toLocaleString() }}
                </p>
              </div>
              <div class="rounded-xl bg-slate-50 p-3">
                <p class="text-xs font-medium text-slate-600">Future Work</p>
                <p class="mt-0.5 text-sm font-bold text-slate-900">
                  £{{ Math.round(financials.committed + financials.tentative).toLocaleString() }}
                </p>
              </div>
              <div class="rounded-xl bg-slate-50 p-3">
                <p class="text-xs font-medium text-slate-600">Investment</p>
                <p class="mt-0.5 text-sm font-bold text-slate-900">
                  £{{ Math.round(financials.investmentTotal).toLocaleString() }}
                </p>
              </div>
            </div>
          </div>
        </AppCard>

        <!-- Expenses Tracker -->
        <AppCard title="Expenses Tracker">
          <template v-if="canEditNotesAndExpenses" #action>
            <button
              type="button"
              aria-label="Add project expense"
              title="Add Expense"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="isExpenseModalOpen = true"
            >
              <Plus class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </template>

          <div v-if="expenses.length === 0" class="py-8 text-center text-slate-600">
            <Receipt class="mx-auto mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
            <p class="text-sm font-medium">No expenses logged.</p>
          </div>

          <div v-else class="max-h-56 space-y-2 overflow-y-auto pe-1">
            <div
              v-for="exp in expenses"
              :key="exp.id"
              class="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
            >
              <div class="flex min-w-0 items-center gap-3">
                <div class="rounded-lg bg-white p-2 text-slate-600 shadow-sm" aria-hidden="true">
                  <PoundSterling class="h-4 w-4" />
                </div>
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold text-slate-900">{{ exp.description }}</p>
                  <p class="text-xs text-slate-600">{{ exp.date }} • {{ exp.category }}</p>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <span class="text-sm font-bold text-slate-900">
                  £{{ exp.amount.toLocaleString() }}
                </span>
                <button
                  v-if="canEditNotesAndExpenses"
                  type="button"
                  :aria-label="`Delete expense ${exp.description}`"
                  title="Delete Expense"
                  class="focus-visible:ring-danger rounded p-1 text-slate-500 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                  @click="deleteExpenseTarget = exp"
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </AppCard>
      </div>

      <!-- Resource Schedule Summary (Batch C ports interactive timeline) -->
      <AppCard title="Resource Schedule">
        <template #action>
          <RouterLink :to="{ name: 'resources' }" class="btn-secondary px-3 py-1.5 text-xs">
            Open Resource Schedule
          </RouterLink>
        </template>
        <p class="text-sm text-slate-600">
          {{ allocations.length }} allocation block{{ allocations.length === 1 ? '' : 's' }}
          scheduled for this project. Interactive project timeline editing will mount here once
          ResourceTimeline is ported in Batch C.
        </p>
      </AppCard>
    </template>

    <!-- 4. Closed Section -->
    <ProjectClosedSection
      v-if="showAllSections || project.status === 'Closed'"
      :project="project"
      :final-budget="budgetToTrackAgainst"
      :total-spend="financials.actualTotal"
      :department-breakdown="financials.departmentBreakdown"
      :can-manage="canManageProject"
      :can-edit-notes="canEditNotesAndExpenses"
      :processing="processing"
      :on-save-outcome="saveClosureOutcome"
      :on-save-notes="(notes) => saveNotes('closeout', notes)"
    />

    <ProjectModals
      :project="project"
      :quote-templates="quoteTemplates"
      :default-today="defaultTodayKey()"
      :processing="processing"
      :remaining-budget="financials.budgetVariance"
      :suggestions="optimizationSuggestions"
      :is-template-modal-open="isTemplateModalOpen"
      :is-budget-modal-open="isBudgetModalOpen"
      :is-edit-project-open="isEditProjectOpen"
      :is-expense-modal-open="isExpenseModalOpen"
      :is-optimization-modal-open="isOptimizationModalOpen"
      :on-save-budget="saveEstimatedBudget"
      :on-save-project="saveProjectDetails"
      :on-add-expense="addExpense"
      :on-apply-optimization="applyOptimizationSuggestions"
      @close-template-modal="isTemplateModalOpen = false"
      @select-template="handleTemplateSelected"
      @close-budget-modal="isBudgetModalOpen = false"
      @close-edit-project="isEditProjectOpen = false"
      @close-expense-modal="isExpenseModalOpen = false"
      @close-optimization-modal="isOptimizationModalOpen = false"
    />

    <QuoteBuilderModal
      :is-open="isQuoteBuilderOpen"
      :project-id="project.id"
      :base-quote="builderBaseQuote"
      :initial-template="builderTemplate"
      :default-uplift="project.defaultUpliftMultiplier"
      :is-external="project.isExternal"
      :on-save="saveQuote"
      @close="isQuoteBuilderOpen = false"
    />

    <ProjectCloseModal
      :is-open="isCloseModalOpen"
      :processing="processing"
      @close="isCloseModalOpen = false"
      @confirm="confirmClose"
    />

    <AppConfirmModal
      :is-open="Boolean(deleteExpenseTarget)"
      title="Delete Expense"
      :message="
        deleteExpenseTarget
          ? `Delete expense &quot;${deleteExpenseTarget.description}&quot; (£${deleteExpenseTarget.amount})?`
          : ''
      "
      confirm-label="Delete Expense"
      variant="danger"
      :loading="processing"
      @confirm="confirmDeleteExpense"
      @cancel="deleteExpenseTarget = null"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    ArrowLeft,
    Calendar,
    CheckCircle2,
    Circle,
    Copy,
    Edit2,
    Eye,
    FileText,
    Globe,
    History,
    LayoutDashboard,
    Lock,
    Plus,
    PoundSterling,
    Receipt,
    Sparkles,
    Trash2,
    Users,
  } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import ProjectCloseModal from '@/components/projects/ProjectCloseModal.vue';
  import ProjectClosedSection from '@/components/projects/ProjectClosedSection.vue';
  import ProjectModals from '@/components/projects/ProjectModals.vue';
  import ProjectRelationshipSummary from '@/components/projects/ProjectRelationshipSummary.vue';
  import QuoteBuilderModal from '@/components/quotes/QuoteBuilderModal.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { AppTabOption } from '@/components/shared/ui/appTabs';
  import { useProjectDetail, type OptimizationSuggestion } from '@/composables/useProjectDetail';
  import type {
    ProjectClosureType,
    ProjectExpense,
    ProjectStatus,
    Quote,
    QuoteTemplate,
  } from '@/types';
  import { parseLocalDate } from '@/utils/date';
  import { calculateQuoteValues } from '@/utils/project';

  type ProjectDetailTab = 'overview' | 'quotes' | 'financials' | 'relationships' | 'closeout';

  const STAGES: ProjectStatus[] = ['Lead', 'Quoting', 'With Client', 'Active', 'Closed'];
  const QUOTE_STATUS_OPTIONS: AppSelectOption[] = [
    { value: 'Draft', label: 'Draft' },
    { value: 'Sent', label: 'Sent' },
    { value: 'Approved', label: 'Approved' },
    { value: 'Rejected', label: 'Rejected' },
  ];

  const route = useRoute();
  const projectId = computed(() => String(route.params.projectId ?? ''));

  const briefingNotesId = useId();
  const quoteStatusPrefixId = useId();

  const {
    project,
    organisation,
    allocations,
    quoteGroups,
    expenses,
    quoteTemplates,
    loading,
    processing,
    approvedBudget,
    budgetToTrackAgainst,
    financials,
    canEditProject,
    canCreateQuote,
    canApproveQuote,
    canManageProject,
    canViewFinancials,
    canManageResources,
    canEditNotesAndExpenses,
    canViewCrm,
    updateStage,
    closeProject,
    saveNotes,
    saveEstimatedBudget,
    saveProjectDetails,
    saveClosureOutcome,
    addExpense,
    deleteExpense,
    saveQuote,
    updateQuoteStatus,
    generateOptimizationSuggestions,
    applyOptimizationSuggestions,
    defaultTodayKey,
    showAllSections,
  } = useProjectDetail(projectId);

  const activeTab = ref<ProjectDetailTab>('overview');
  const visibleTabs = computed<AppTabOption<ProjectDetailTab>[]>(() => {
    const tabs: AppTabOption<ProjectDetailTab>[] = [
      { value: 'overview', label: 'Overview', icon: LayoutDashboard },
      {
        value: 'quotes',
        label: 'Quotes',
        icon: FileText,
        badge: quoteGroups.value.length || undefined,
      },
    ];
    if (canViewFinancials.value || canEditNotesAndExpenses.value) {
      tabs.push({ value: 'financials', label: 'Financials', icon: PoundSterling });
    }
    if (canViewCrm.value) {
      tabs.push({ value: 'relationships', label: 'Relationships', icon: Users });
    }
    if (project.value?.status === 'Closed') {
      tabs.push({ value: 'closeout', label: 'Closeout', icon: CheckCircle2 });
    }
    return tabs;
  });

  watch(visibleTabs, (tabs) => {
    if (!tabs.some((t) => t.value === activeTab.value)) {
      activeTab.value = 'overview';
    }
  });

  const briefingNotesDraft = ref('');
  const expandedHistory = ref<Record<string, boolean>>({});
  const isTemplateModalOpen = ref(false);
  const isBudgetModalOpen = ref(false);
  const isEditProjectOpen = ref(false);
  const isExpenseModalOpen = ref(false);
  const isOptimizationModalOpen = ref(false);
  const isQuoteBuilderOpen = ref(false);
  const builderBaseQuote = ref<Quote | null>(null);
  const builderTemplate = ref<QuoteTemplate | null>(null);
  const optimizationSuggestions = ref<OptimizationSuggestion[]>([]);
  const deleteExpenseTarget = ref<ProjectExpense | null>(null);
  const isCloseModalOpen = ref(false);

  const selectStage = (stage: ProjectStatus): void => {
    if (stage === 'Closed' && project.value?.status !== 'Closed') {
      isCloseModalOpen.value = true;
      return;
    }
    void updateStage(stage);
  };

  const confirmClose = async (type: ProjectClosureType, reason: string): Promise<void> => {
    if (await closeProject(type, reason)) isCloseModalOpen.value = false;
  };

  watch(
    () => project.value?.briefingNotes,
    (notes) => {
      briefingNotesDraft.value = notes ?? '';
    },
    { immediate: true },
  );

  const currentStageIndex = computed(() =>
    project.value ? STAGES.indexOf(project.value.status) : -1,
  );

  const segmentPct = computed(() => {
    const base = budgetToTrackAgainst.value;
    if (base <= 0) {
      return { levy: 0, expenses: 0, actualLabor: 0, committed: 0, tentative: 0 };
    }
    const clamp = (val: number): number => Math.max(0, Math.min(100, (val / base) * 100));
    return {
      levy: clamp(financials.value.levy),
      expenses: clamp(financials.value.expenses),
      actualLabor: clamp(financials.value.actualLabor),
      committed: clamp(financials.value.committed),
      tentative: clamp(financials.value.tentative),
    };
  });

  const formatDisplayDate = (dateStr: string): string => {
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'TBD';
    return parsed.toLocaleDateString('en-GB');
  };

  const toggleHistory = (groupId: string): void => {
    expandedHistory.value = {
      ...expandedHistory.value,
      [groupId]: !expandedHistory.value[groupId],
    };
  };

  const quoteStatusSelectClass = (status: Quote['status']): string => {
    const base = 'min-h-[32px] min-w-[110px] py-1 text-xs font-bold';
    if (status === 'Approved') return `${base} border-emerald-200 bg-emerald-50 text-emerald-800`;
    if (status === 'Sent') return `${base} border-blue-200 bg-blue-50 text-blue-800`;
    return `${base} text-slate-700`;
  };

  const handleQuoteStatusChange = (quote: Quote, nextStatus: string): void => {
    void updateQuoteStatus(quote, nextStatus as Quote['status']);
  };

  const handleTemplateSelected = (tpl: QuoteTemplate | null): void => {
    isTemplateModalOpen.value = false;
    builderBaseQuote.value = null;
    builderTemplate.value = tpl;
    isQuoteBuilderOpen.value = true;
  };

  const openNewVersionBuilder = (quote: Quote): void => {
    builderBaseQuote.value = quote;
    builderTemplate.value = null;
    isQuoteBuilderOpen.value = true;
  };

  const openOptimizationModal = (): void => {
    optimizationSuggestions.value = generateOptimizationSuggestions();
    isOptimizationModalOpen.value = true;
  };

  const confirmDeleteExpense = async (): Promise<void> => {
    if (!deleteExpenseTarget.value) return;
    const ok = await deleteExpense(deleteExpenseTarget.value);
    if (ok) deleteExpenseTarget.value = null;
  };
</script>
