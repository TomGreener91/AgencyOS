<template>
  <AppLoadingScreen v-if="loading" full-page message="Loading quote review..." />

  <main v-else class="bg-background min-h-screen px-4 py-10">
    <div v-if="!quote || !project" class="mx-auto max-w-2xl">
      <AppCard class="text-center">
        <h1 class="mb-2 text-xl font-bold text-slate-900">Quote Not Found</h1>
        <p class="mb-6 text-sm text-slate-600">
          The requested quote could not be loaded or may have been removed.
        </p>
        <RouterLink :to="{ name: 'projects' }" class="btn-secondary inline-flex">
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to Projects</span>
        </RouterLink>
      </AppCard>
    </div>

    <div v-else class="mx-auto max-w-4xl space-y-6">
      <!-- Top Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <RouterLink
          :to="{ name: 'project-detail', params: { projectId: project.id } }"
          class="btn-secondary"
        >
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to Project</span>
        </RouterLink>

        <button type="button" class="btn-secondary" @click="printPage">
          <Printer class="h-4 w-4" aria-hidden="true" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      <!-- Header Card -->
      <AppCard class="text-center">
        <h1>{{ organisation?.name ?? 'Organisation' }} Quote Review</h1>
        <p class="muted mx-auto mt-2 max-w-2xl">
          Please review the estimate below for
          <strong class="text-slate-900">{{ project.name }}</strong>. This quote outlines the
          proposed resources, timeline, and organisation investment.
        </p>
        <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
          <AppBadge :variant="statusVariant">Status: {{ quote.status }}</AppBadge>
          <AppBadge variant="neutral">Version {{ quote.version }}</AppBadge>
        </div>
      </AppCard>

      <!-- Estimate Details -->
      <AppCard>
        <div
          class="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4"
        >
          <h2 class="text-lg font-bold text-slate-900">
            {{ quote.description || 'Project Estimate' }}
          </h2>
          <span class="text-xs font-medium text-slate-600"> Created: {{ quote.dateCreated }} </span>
        </div>

        <div class="space-y-8">
          <!-- Scope Sections (Uplifted Organisation-Facing Rates) -->
          <section v-for="section in displaySections" :key="section.id" class="space-y-3">
            <h3 class="text-sm font-bold tracking-wider text-slate-700 uppercase">
              {{ section.name }}
            </h3>
            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full text-start text-sm">
                <thead
                  class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
                >
                  <tr>
                    <th scope="col" class="px-4 py-3 text-start">Role / Item</th>
                    <th scope="col" class="px-4 py-3 text-start">Details</th>
                    <th scope="col" class="px-4 py-3 text-end">Cost</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="item in section.items" :key="item.id">
                    <td class="px-4 py-3 font-bold text-slate-900">{{ item.roleName }}</td>
                    <td class="px-4 py-3 text-slate-700">
                      {{ item.hours }} hrs @ £{{ getClientRate(item.rate).toLocaleString() }}/hr
                    </td>
                    <td class="px-4 py-3 text-end font-semibold text-slate-900">
                      £{{ getClientLineTotal(item.hours, item.rate).toLocaleString() }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Percentage-Based Support & Management -->
          <section v-if="quote.percentageItems.length > 0" class="space-y-3">
            <h3 class="text-sm font-bold tracking-wider text-slate-700 uppercase">
              Support &amp; Management
            </h3>
            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full text-start text-sm">
                <thead
                  class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
                >
                  <tr>
                    <th scope="col" class="px-4 py-3 text-start">Role</th>
                    <th scope="col" class="px-4 py-3 text-start">Allocation</th>
                    <th scope="col" class="px-4 py-3 text-end">Cost</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="pItem in quote.percentageItems" :key="pItem.id">
                    <td class="px-4 py-3 font-bold text-slate-900">{{ pItem.roleName }}</td>
                    <td class="px-4 py-3 text-slate-700">{{ pItem.percentage }}% Allocation</td>
                    <td class="px-4 py-3 text-end font-semibold text-slate-900">
                      £{{ getClientPercentageTotal(pItem.percentage, pItem.rate).toLocaleString() }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Expenses -->
          <section v-if="quote.expenses.length > 0" class="space-y-3">
            <h3 class="text-sm font-bold tracking-wider text-slate-700 uppercase">Expenses</h3>
            <div class="overflow-x-auto rounded-xl border border-slate-200">
              <table class="w-full text-start text-sm">
                <thead
                  class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
                >
                  <tr>
                    <th scope="col" class="px-4 py-3 text-start">Description</th>
                    <th scope="col" class="px-4 py-3 text-start">Category</th>
                    <th scope="col" class="px-4 py-3 text-end">Cost</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="exp in quote.expenses" :key="exp.id">
                    <td class="px-4 py-3 font-bold text-slate-900">{{ exp.description }}</td>
                    <td class="px-4 py-3 text-slate-700">Expense</td>
                    <td class="px-4 py-3 text-end font-semibold text-slate-900">
                      £{{ exp.amount.toLocaleString() }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- Summary Box -->
          <div class="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <dl class="space-y-2 text-sm">
              <div class="flex justify-between">
                <dt class="text-slate-600">Subtotal (Labor + Expenses)</dt>
                <dd class="font-semibold text-slate-900">
                  £{{
                    roundCurrency(
                      calculated.upliftedLaborCost + calculated.totalExpenses,
                    ).toLocaleString()
                  }}
                </dd>
              </div>
              <div v-if="quote.config.contingencyPercent > 0" class="flex justify-between">
                <dt class="text-slate-600">Contingency ({{ quote.config.contingencyPercent }}%)</dt>
                <dd class="font-semibold text-slate-900">
                  £{{ calculated.contingencyAmount.toLocaleString() }}
                </dd>
              </div>
              <div v-if="(quote.externalLevyPercent || 0) > 0" class="flex justify-between">
                <dt class="text-slate-600">External Levy ({{ quote.externalLevyPercent }}%)</dt>
                <dd class="font-semibold text-slate-900">
                  £{{ calculated.externalLevyAmount.toLocaleString() }}
                </dd>
              </div>
              <div
                class="flex justify-between border-t border-slate-300 pt-3 text-lg font-black text-slate-900"
              >
                <dt>Total Estimate</dt>
                <dd>£{{ calculated.totalAmount.toLocaleString() }}</dd>
              </div>
            </dl>
          </div>

          <!-- Terms -->
          <div class="border-t border-slate-100 pt-4 text-xs text-slate-600">
            <h3 class="mb-2 font-bold text-slate-800 uppercase">Terms &amp; Conditions</h3>
            <ul class="list-disc space-y-1 ps-5">
              <li>Valid for 30 days from date of issue.</li>
              <li>Payment terms: 50% upfront, 50% on delivery.</li>
              <li>Changes to scope may result in additional costs.</li>
            </ul>
          </div>
        </div>
      </AppCard>

      <!-- Action Footer -->
      <div class="print:hidden">
        <div
          v-if="quote.status === 'Approved'"
          role="status"
          class="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center"
        >
          <CheckCircle2 class="mx-auto mb-2 h-8 w-8 text-emerald-700" aria-hidden="true" />
          <h2 class="text-lg font-bold text-emerald-950">Quote Approved</h2>
          <p class="mt-1 text-sm text-emerald-800">
            Thank you! We have been notified and will proceed with the project.
          </p>
        </div>

        <div
          v-else-if="canApproveQuote"
          class="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"
        >
          <button
            type="button"
            :disabled="isApproving"
            class="focus-visible:ring-success inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-8 py-3.5 text-base font-bold text-white shadow-lg transition-colors hover:bg-emerald-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
            @click="handleApprove"
          >
            <AppLoader v-if="isApproving" :size="18" label="Processing" color-class="text-white" />
            <CheckCircle2 v-else class="h-5 w-5" aria-hidden="true" />
            <span>{{ isApproving ? 'Processing...' : 'Approve Quote' }}</span>
          </button>
          <p class="text-xs text-slate-600">
            By clicking approve, you agree to the terms listed above.
          </p>
        </div>

        <div
          v-else
          class="rounded-2xl border border-slate-200 bg-white p-4 text-center text-xs font-medium text-slate-600"
        >
          You have read-only access to this quote review. Contact a project approver to mark it
          approved.
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
  import { ArrowLeft, CheckCircle2, Printer } from 'lucide-vue-next';
  import { computed, ref, watch } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import { dataService } from '@/services/data.service';
  import { useAuthStore } from '@/stores/auth.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useToastStore } from '@/stores/toast.store';
  import type { Organisation, Project, Quote } from '@/types';
  import { logger } from '@/utils/logger';
  import { calculateQuoteValues, roundCurrency, roundToQuarter } from '@/utils/project';

  const route = useRoute();
  const authStore = useAuthStore();
  const toastStore = useToastStore();

  const quoteId = computed(() => String(route.params.quoteId ?? ''));
  const quote = ref<Quote | null>(null);
  const project = ref<Project | null>(null);
  const organisation = ref<Organisation | null>(null);
  const loading = ref(true);
  const isApproving = ref(false);
  let loadSequence = 0;

  const canApproveQuote = computed(
    () =>
      authStore.isAdmin ||
      authStore.hasAccess('projects', 'approve_quote') ||
      authStore.hasAccess('projects', 'modify'),
  );

  const loadQuote = async (id: string): Promise<void> => {
    if (!id) {
      quote.value = null;
      loading.value = false;
      return;
    }

    const seq = ++loadSequence;
    loading.value = true;

    try {
      const loadedQuote = await dataService.getQuoteById(id);
      if (seq !== loadSequence) return;

      if (!loadedQuote) {
        quote.value = null;
        project.value = null;
        organisation.value = null;
        return;
      }

      const loadedProject = await dataService.getProjectById(loadedQuote.projectId);
      const loadedOrganisation = loadedProject
        ? await dataService.getOrganisationById(loadedProject.organisationId)
        : undefined;

      if (seq !== loadSequence) return;

      quote.value = loadedQuote;
      project.value = loadedProject ?? null;
      organisation.value = loadedOrganisation ?? null;
    } catch (err: unknown) {
      if (seq !== loadSequence) return;
      logger.error('Failed to load quote review:', err);
      toastStore.error('Unable to load quote details.');
    } finally {
      if (seq === loadSequence) {
        loading.value = false;
      }
    }
  };

  watch(
    quoteId,
    (id) => {
      void loadQuote(id);
    },
    { immediate: true },
  );

  const uplift = computed(() => quote.value?.config.upliftMultiplier || 1);

  const calculated = computed(() =>
    quote.value
      ? calculateQuoteValues(quote.value)
      : {
          baseLaborCost: 0,
          percentageLaborCost: 0,
          totalLaborCost: 0,
          upliftedLaborCost: 0,
          totalExpenses: 0,
          contingencyAmount: 0,
          externalLevyAmount: 0,
          totalAmount: 0,
        },
  );

  const baseHours = computed(() =>
    (quote.value?.items ?? []).reduce((sum, item) => sum + (Number(item.hours) || 0), 0),
  );

  const displaySections = computed(() => {
    const q = quote.value;
    if (!q) return [];
    const secs =
      q.sections && q.sections.length > 0 ? q.sections : [{ id: 'sec_legacy', name: 'Scope' }];
    return secs
      .map((sec, idx) => ({
        ...sec,
        items: q.items.filter(
          (item) => item.sectionId === sec.id || (!item.sectionId && idx === 0),
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  });

  const statusVariant = computed<BadgeVariant>(() => {
    if (quote.value?.status === 'Approved') return 'success';
    if (quote.value?.status === 'Rejected') return 'danger';
    return 'warning';
  });

  const getClientRate = (internalRate: number): number =>
    roundCurrency(internalRate * uplift.value);

  const getClientLineTotal = (hours: number, internalRate: number): number =>
    roundCurrency(hours * internalRate * uplift.value);

  const getClientPercentageTotal = (percentage: number, internalRate: number): number => {
    const calcHours = roundToQuarter(baseHours.value * (percentage / 100));
    return roundCurrency(calcHours * internalRate * uplift.value);
  };

  const printPage = (): void => {
    window.print();
  };

  const handleApprove = async (): Promise<void> => {
    if (!quote.value || !project.value || !canApproveQuote.value || isApproving.value) return;

    isApproving.value = true;
    try {
      await dataService.approveQuoteAndActivateProject(quote.value, project.value);
      quote.value = { ...quote.value, status: 'Approved' };
      // Approval moves the project on and sets its approved revenue: reload it for the CRM figures.
      const activated = await dataService.getProjectById(project.value.id);
      if (activated) {
        project.value = activated;
        useCrmStore().cacheProject(activated);
      } else if (['Lead', 'Quoting', 'With Client'].includes(project.value.status)) {
        project.value = { ...project.value, status: 'Active' };
      }
      toastStore.success('Quote approved and project activated.');
    } catch (err: unknown) {
      logger.error('Failed to approve quote:', err);
      toastStore.error('Unable to approve quote. Please try again.');
    } finally {
      isApproving.value = false;
    }
  };
</script>
