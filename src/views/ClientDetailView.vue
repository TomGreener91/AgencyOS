<template>
  <AppLoadingScreen v-if="loading" message="Loading client details..." />

  <AppPageLayout v-else-if="!client">
    <div class="card-surface p-8 text-center">
      <p class="mb-4 text-sm font-medium text-slate-600">Client not found.</p>
      <RouterLink :to="{ name: 'crm' }" class="btn-secondary inline-flex">
        <ArrowLeft class="h-4 w-4" aria-hidden="true" />
        <span>Back to Directory</span>
      </RouterLink>
    </div>
  </AppPageLayout>

  <AppPageLayout v-else>
    <template #header>
      <div class="mb-4">
        <RouterLink
          :to="{ name: 'crm' }"
          class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft class="h-4 w-4" aria-hidden="true" />
          <span>Back to Directory</span>
        </RouterLink>
      </div>

      <div
        class="flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center"
      >
        <div class="flex items-start gap-4">
          <div
            class="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl"
            :class="
              client.type === 'Person' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
            "
            aria-hidden="true"
          >
            <User v-if="client.type === 'Person'" class="h-8 w-8" />
            <Building2 v-else class="h-8 w-8" />
          </div>
          <div class="min-w-0">
            <h1>{{ client.name }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2.5">
              <span class="text-sm font-medium text-slate-600">
                {{ sectorLookup.get(client.sectorId)?.name ?? 'Unknown' }}
              </span>
              <AppBadge :variant="client.status === 'Active' ? 'success' : 'neutral'">
                {{ client.status }}
              </AppBadge>
              <span
                v-if="latestEngagement"
                class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
              >
                <Clock class="h-3 w-3" aria-hidden="true" />
                <span>Last engaged: {{ formatDisplayDate(latestEngagement.date) }}</span>
              </span>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <label :for="timeFilterId" class="flex items-center gap-2">
            <Filter class="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span class="sr-only">Filter client projects by period</span>
            <select
              :id="timeFilterId"
              v-model="timeFilter"
              class="input-base w-auto bg-slate-50 py-2 font-medium"
            >
              <option value="all">All Time</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
              <option value="last_year">Last Year</option>
            </select>
          </label>

          <button
            v-if="canEditCrm"
            type="button"
            class="btn-secondary"
            @click="isEditClientOpen = true"
          >
            <Edit2 class="h-4 w-4" aria-hidden="true" />
            <span>Edit Details</span>
          </button>

          <button
            v-if="canAddProject"
            type="button"
            class="btn-primary"
            @click="isOpportunityOpen = true"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Create Opportunity</span>
          </button>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <!-- Left Column -->
      <div class="space-y-6 xl:col-span-2">
        <div
          class="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5"
        >
          <AppStatCard
            color="blue"
            :title="timeFilter === 'all' ? 'Lifetime Revenue' : 'Period Revenue'"
            :value="`£${kpis.totalRevenue.toLocaleString()}`"
          />
          <AppStatCard color="green" title="Win Rate" :value="`${kpis.winRate}%`" />
          <AppStatCard
            color="indigo"
            title="Active Value"
            :value="`£${kpis.approvedPipelineValue.toLocaleString()}`"
          />
          <AppStatCard
            color="amber"
            title="Est. Pipeline"
            :value="`£${kpis.estimatedUpcomingValue.toLocaleString()}`"
          />
          <AppStatCard
            color="purple"
            title="Avg. Project"
            :value="`£${Math.round(kpis.avgProjectValue).toLocaleString()}`"
          />
        </div>

        <!-- Project History Table -->
        <AppCard
          :title="`Project History${timeFilter !== 'all' ? ' (Filtered)' : ''}`"
          no-padding
          class="overflow-hidden"
        >
          <div class="overflow-x-auto">
            <table class="w-full text-start text-sm">
              <thead
                class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
              >
                <tr>
                  <th scope="col" class="px-6 py-3.5 text-start">Project Name</th>
                  <th scope="col" class="px-6 py-3.5 text-start">Timeline</th>
                  <th scope="col" class="px-6 py-3.5 text-end">Value</th>
                  <th scope="col" class="px-6 py-3.5 text-end">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr v-if="filteredProjects.length === 0">
                  <td colspan="4" class="p-8 text-center text-sm text-slate-600">
                    No projects found for this period.
                  </td>
                </tr>
                <tr v-for="project in filteredProjects" :key="project.id" class="hover:bg-slate-50">
                  <td class="px-6 py-4 font-bold">
                    <RouterLink
                      :to="{ name: 'project-detail', params: { projectId: project.id } }"
                      class="text-primary hover:underline"
                    >
                      {{ project.name }}
                    </RouterLink>
                  </td>
                  <td class="px-6 py-4 text-xs text-slate-600">
                    {{ formatDisplayDate(project.startDate) }} —
                    {{ project.dueDate ? formatDisplayDate(project.dueDate) : 'TBD' }}
                  </td>
                  <td class="px-6 py-4 text-end font-semibold text-slate-900">
                    £{{ getProjectDisplayBudget(project).value.toLocaleString() }}
                    <span
                      v-if="
                        getProjectDisplayBudget(project).isEstimated &&
                        getProjectDisplayBudget(project).value > 0
                      "
                      class="text-xs font-normal text-slate-600"
                    >
                      (Est)
                    </span>
                  </td>
                  <td class="px-6 py-4 text-end">
                    <AppBadge :variant="getProjectStatusVariant(project)">
                      {{
                        project.status === 'Closed' && project.closureType
                          ? `${project.status} (${project.closureType})`
                          : project.status
                      }}
                    </AppBadge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </AppCard>

        <!-- Engagement History -->
        <AppCard title="Engagement History">
          <template v-if="canAddEngagement" #action>
            <button
              type="button"
              class="btn-secondary px-3 py-1.5 text-xs"
              @click="isEngagementOpen = true"
            >
              <MessageSquare class="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Engagement</span>
            </button>
          </template>

          <div v-if="engagements.length === 0" class="py-6 text-center text-sm text-slate-600">
            No engagements logged yet.
          </div>

          <div v-else class="space-y-6">
            <div class="space-y-6 border-s-2 border-slate-200 ps-5">
              <div v-for="eng in paginatedEngagements" :key="eng.id" class="relative space-y-2">
                <div
                  class="absolute -start-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white shadow-sm"
                  :class="getEngagementIconClass(eng.type ?? 'Other')"
                  aria-hidden="true"
                >
                  <Users v-if="eng.type === 'Meeting'" class="h-3 w-3" />
                  <Phone v-else-if="eng.type === 'Call'" class="h-3 w-3" />
                  <MessageSquare v-else class="h-3 w-3" />
                </div>

                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 class="text-sm font-bold text-slate-900">{{ eng.subject }}</h3>
                    <p class="text-xs font-medium text-slate-600">
                      {{ formatDisplayDate(eng.date) }} • {{ eng.type }}
                    </p>
                  </div>
                  <div class="flex -space-x-1.5">
                    <span
                      v-for="host in getEngagementHosts(eng)"
                      :key="host.id"
                      :title="host.fullName"
                      class="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
                    >
                      {{ host.fullName.slice(0, 1).toUpperCase() }}
                    </span>
                  </div>
                </div>

                <p class="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{{ eng.notes }}</p>

                <div
                  v-if="eng.actionItems"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
                >
                  <CheckCircle class="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Action: {{ eng.actionItems }}</span>
                </div>

                <p
                  v-if="eng.externalAttendeeNames?.length"
                  class="text-xs font-medium text-slate-600"
                >
                  With: {{ eng.externalAttendeeNames.join(', ') }}
                </p>
              </div>
            </div>

            <div
              v-if="totalEngagementPages > 1"
              class="flex items-center justify-between border-t border-slate-100 pt-4"
            >
              <button
                type="button"
                aria-label="Previous engagement page"
                :disabled="engagementPage <= 1"
                class="btn-secondary px-3 py-1.5 text-xs"
                @click="engagementPage = Math.max(1, engagementPage - 1)"
              >
                <ChevronLeft class="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <span class="text-xs font-semibold text-slate-600">
                Page {{ engagementPage }} of {{ totalEngagementPages }}
              </span>

              <button
                type="button"
                aria-label="Next engagement page"
                :disabled="engagementPage >= totalEngagementPages"
                class="btn-secondary px-3 py-1.5 text-xs"
                @click="engagementPage = Math.min(totalEngagementPages, engagementPage + 1)"
              >
                <span>Next</span>
                <ChevronRight class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </AppCard>
      </div>

      <!-- Right Column -->
      <div class="space-y-6">
        <AppCard title="Client Details">
          <div class="space-y-4">
            <div class="flex items-start gap-3">
              <Mail class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div class="min-w-0">
                <div class="text-xs font-medium text-slate-500">Email Address</div>
                <a
                  :href="`mailto:${client.contactEmail}`"
                  class="text-primary block truncate text-sm font-medium hover:underline"
                >
                  {{ client.contactEmail }}
                </a>
              </div>
            </div>

            <div class="flex items-start gap-3">
              <Phone class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div class="min-w-0">
                <div class="text-xs font-medium text-slate-500">Phone Number</div>
                <div v-if="displayPhone" class="text-sm font-medium text-slate-900">
                  {{ displayPhone }}
                </div>
                <div v-else class="text-sm text-slate-500 italic">Not set</div>
              </div>
            </div>

            <div class="flex items-start gap-3">
              <Globe class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div class="min-w-0">
                <div class="text-xs font-medium text-slate-500">Website</div>
                <a
                  v-if="websiteHref"
                  :href="websiteHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-primary block text-sm font-medium break-all hover:underline"
                >
                  {{ client.website?.trim() }}
                </a>
                <div
                  v-else-if="client.website?.trim()"
                  class="text-sm font-medium break-all text-slate-900"
                >
                  {{ client.website.trim() }}
                </div>
                <div v-else class="text-sm text-slate-500 italic">Not set</div>
              </div>
            </div>

            <div class="flex items-start gap-3">
              <MapPin class="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div class="min-w-0">
                <div class="text-xs font-medium text-slate-500">Headquarters</div>
                <div v-if="client.headquarters?.trim()" class="text-sm font-medium text-slate-900">
                  {{ client.headquarters.trim() }}
                </div>
                <div v-else class="text-sm text-slate-500 italic">Not set</div>
              </div>
            </div>
          </div>

          <hr class="my-4 border-slate-100" />

          <div class="rounded-lg border border-slate-200/80 bg-slate-50 p-3">
            <h3 class="mb-2 text-xs font-semibold tracking-wider text-slate-600 uppercase">
              Internal Owner(s)
            </h3>
            <div v-if="clientOwners.length === 0" class="text-sm text-slate-500 italic">
              No internal owner assigned.
            </div>
            <ul v-else class="flex flex-col gap-2">
              <li v-for="owner in clientOwners" :key="owner.id" class="flex items-center gap-2.5">
                <div
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-indigo-100 text-xs font-bold text-indigo-700"
                  aria-hidden="true"
                >
                  {{ getInitials(owner.fullName) }}
                </div>
                <div class="min-w-0 text-xs">
                  <p class="truncate font-bold text-slate-900">
                    {{ owner.fullName }}
                    <span v-if="owner.archived" class="text-red-700">(Archived)</span>
                  </p>
                  <p class="truncate text-slate-600">{{ owner.jobTitle }}</p>
                </div>
              </li>
            </ul>
          </div>
        </AppCard>

        <AppCard v-if="client.type === 'Company'" title="Key Contacts">
          <template v-if="canManageContacts" #action>
            <button
              type="button"
              aria-label="Add new contact"
              title="Add Contact"
              class="focus-visible:ring-primary rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
              @click="openContactModal(null)"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
            </button>
          </template>

          <div v-if="activeContacts.length === 0" class="text-xs text-slate-600 italic">
            No active contacts.
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="contact in activeContacts"
              :key="contact.id"
              class="group relative rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            >
              <div
                v-if="canManageContacts"
                class="absolute end-2.5 top-2.5 flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
              >
                <button
                  type="button"
                  :aria-label="`Edit ${contact.name}`"
                  title="Edit Contact"
                  class="focus-visible:ring-primary rounded p-1 text-slate-500 hover:bg-white hover:text-blue-700 focus-visible:ring-2 focus-visible:outline-none"
                  @click="openContactModal(contact)"
                >
                  <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  :aria-label="`Archive ${contact.name}`"
                  title="Archive Contact"
                  class="focus-visible:ring-primary rounded p-1 text-slate-500 hover:bg-white hover:text-red-700 focus-visible:ring-2 focus-visible:outline-none"
                  @click="archiveContactTarget = contact"
                >
                  <Archive class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div class="flex flex-wrap items-center gap-2 pe-12">
                <p class="text-sm font-bold text-slate-900">{{ contact.name }}</p>
                <AppBadge v-if="contact.isPrimary" variant="info">Primary</AppBadge>
              </div>
              <p class="text-xs font-medium text-slate-600">{{ contact.role }}</p>
              <a
                :href="`mailto:${contact.email}`"
                class="text-primary mt-1 block truncate text-xs hover:underline"
              >
                {{ contact.email }}
              </a>
              <p v-if="contact.phone" class="mt-0.5 text-xs text-slate-600">{{ contact.phone }}</p>
            </div>
          </div>
        </AppCard>

        <ClientDistributionChart :slices="distributionSlices" />
      </div>
    </div>

    <ClientModals
      :client="client"
      :active-sectors="activeSectors"
      :active-staff="activeStaff"
      :active-contacts="activeContacts"
      :default-today="defaultTodayKey()"
      :processing="processing"
      :is-edit-client-open="isEditClientOpen"
      :is-opportunity-open="isOpportunityOpen"
      :is-engagement-open="isEngagementOpen"
      :is-contact-open="isContactOpen"
      :editing-contact="editingContact"
      :on-save-client="updateClientDetails"
      :on-create-opportunity="createOpportunity"
      :on-log-engagement="logEngagement"
      :on-save-contact="saveContact"
      @close-edit-client="isEditClientOpen = false"
      @close-opportunity="isOpportunityOpen = false"
      @close-engagement="isEngagementOpen = false"
      @close-contact="isContactOpen = false"
    />

    <AppConfirmModal
      :is-open="Boolean(archiveContactTarget)"
      title="Archive Contact"
      :message="
        archiveContactTarget ? `Archive ${archiveContactTarget.name} from ${client.name}?` : ''
      "
      confirm-label="Archive"
      variant="danger"
      :loading="processing"
      @confirm="confirmArchiveContact"
      @cancel="archiveContactTarget = null"
    />
  </AppPageLayout>
</template>

<script setup lang="ts">
  import {
    Archive,
    ArrowLeft,
    Building2,
    CheckCircle,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit2,
    Filter,
    Globe,
    Mail,
    MapPin,
    MessageSquare,
    Phone,
    Plus,
    User,
    Users,
  } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { RouterLink, useRoute } from 'vue-router';
  import ClientDistributionChart from '@/components/crm/ClientDistributionChart.vue';
  import ClientModals from '@/components/crm/ClientModals.vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge, { type BadgeVariant } from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppStatCard from '@/components/shared/ui/AppStatCard.vue';
  import { useClientDetail } from '@/composables/useClientDetail';
  import type { ClientContact, Engagement, EngagementType, Project, Staff } from '@/types';
  import { parseLocalDate } from '@/utils/date';

  const route = useRoute();
  const clientId = computed(() => String(route.params.clientId ?? ''));
  const timeFilterId = useId();

  const {
    client,
    loading,
    processing,
    timeFilter,
    engagementPage,
    totalEngagementPages,
    paginatedEngagements,
    engagements,
    filteredProjects,
    activeSectors,
    activeStaff,
    activeContacts,
    primaryContact,
    clientOwners,
    latestEngagement,
    sectorLookup,
    staffLookup,
    kpis,
    distributionSlices,
    canEditCrm,
    canManageContacts,
    canAddEngagement,
    canAddProject,
    getProjectDisplayBudget,
    updateClientDetails,
    createOpportunity,
    logEngagement,
    saveContact,
    archiveContact,
    defaultTodayKey,
  } = useClientDetail(clientId);

  const isEditClientOpen = ref(false);
  const isOpportunityOpen = ref(false);
  const isEngagementOpen = ref(false);
  const isContactOpen = ref(false);
  const editingContact = ref<ClientContact | null>(null);
  const archiveContactTarget = ref<ClientContact | null>(null);

  const getWebsiteHref = (raw?: string): string | null => {
    const trimmed = raw?.trim();
    if (!trimmed) return null;
    if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
      return null;
    }
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
      return null;
    }
  };

  const displayPhone = computed(
    () => client.value?.phone?.trim() || primaryContact.value?.phone?.trim() || '',
  );

  const websiteHref = computed(() => getWebsiteHref(client.value?.website));

  const formatDisplayDate = (dateStr: string): string => {
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'TBD';
    return parsed.toLocaleDateString('en-GB');
  };

  const getInitials = (fullName: string): string => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  };

  const getProjectStatusVariant = (project: Project): BadgeVariant => {
    if (project.status === 'Active') return 'success';
    if (project.status === 'Closed') {
      return project.closureType === 'Won' ? 'neutral' : 'danger';
    }
    return 'warning';
  };

  const getEngagementIconClass = (type: EngagementType): string => {
    if (type === 'Meeting') return 'bg-blue-100 text-blue-700';
    if (type === 'Call') return 'bg-emerald-100 text-emerald-700';
    return 'bg-slate-100 text-slate-700';
  };

  const getEngagementHosts = (eng: Engagement): Staff[] => {
    if (!Array.isArray(eng.internalAttendeeIds)) return [];
    return eng.internalAttendeeIds
      .map((id) => staffLookup.value.get(id))
      .filter((s): s is Staff => Boolean(s));
  };

  const openContactModal = (contact: ClientContact | null): void => {
    editingContact.value = contact;
    isContactOpen.value = true;
  };

  const confirmArchiveContact = async (): Promise<void> => {
    if (!archiveContactTarget.value) return;
    const ok = await archiveContact(archiveContactTarget.value);
    if (ok) archiveContactTarget.value = null;
  };
</script>
