<template>
  <AppLoadingScreen v-if="loading" message="Loading engagements..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader
        title="CRM"
        description="Every logged touchpoint across people and organisations."
      >
        <template #actions>
          <button v-if="canAddEngagement" type="button" class="btn-primary" @click="openModal">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Log Engagement</span>
          </button>
        </template>
      </AppPageHeader>
      <CrmTabs />

      <div class="mt-4 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label :for="searchInputId" class="relative block">
          <span class="sr-only">Search engagements by subject, client, or type</span>
          <Search
            class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="searchTerm"
            type="text"
            placeholder="Search subject, client, or type..."
            class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
          />
        </label>
      </div>
    </template>

    <AppCard no-padding class="overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="w-32 px-6 py-4 text-start">Date</th>
              <th scope="col" class="w-48 px-6 py-4 text-start">Client</th>
              <th scope="col" class="w-32 px-6 py-4 text-start">Type</th>
              <th scope="col" class="px-6 py-4 text-start">Subject / Notes</th>
              <th scope="col" class="w-48 px-6 py-4 text-start">Internal Team</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-if="filteredEngagements.length === 0">
              <td colspan="5" class="p-8 text-center text-sm text-slate-600">
                No engagements found.
              </td>
            </tr>
            <tr v-for="eng in filteredEngagements" :key="eng.id" class="hover:bg-slate-50">
              <td class="px-6 py-4 align-top whitespace-nowrap text-slate-700">
                <div class="flex items-center gap-1.5">
                  <Calendar class="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{{ formatEngagementDate(eng.date) }}</span>
                </div>
              </td>
              <td class="px-6 py-4 align-top font-bold text-slate-900">
                {{ clientLookup.get(eng.clientId)?.name ?? 'Unknown Client' }}
              </td>
              <td class="px-6 py-4 align-top">
                <AppBadge variant="neutral">{{ eng.type }}</AppBadge>
              </td>
              <td class="px-6 py-4 align-top">
                <p class="font-bold text-slate-900">{{ eng.subject }}</p>
                <p class="mt-1 line-clamp-2 text-xs text-slate-600">{{ eng.notes }}</p>
                <div
                  v-if="eng.actionItems"
                  class="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900"
                >
                  <CheckCircle class="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>Action: {{ eng.actionItems }}</span>
                </div>
              </td>
              <td class="px-6 py-4 align-top">
                <div class="flex -space-x-2 overflow-hidden">
                  <span
                    v-for="member in getAttendees(eng)"
                    :key="member.id"
                    :title="member.fullName"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
                  >
                    {{ member.fullName.slice(0, 1).toUpperCase() }}
                  </span>
                </div>
                <p v-if="getAttendees(eng).length > 0" class="mt-1.5 text-xs text-slate-600">
                  {{
                    getAttendees(eng)
                      .map((m) => m.fullName)
                      .join(', ')
                  }}
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppCard>

    <AppModal
      :is-open="isModalOpen"
      title="Log New Engagement"
      max-width="max-w-lg"
      :close-on-backdrop="!processing"
      @close="isModalOpen = false"
    >
      <form :id="formId" class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="formError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {{ formError }}
        </div>

        <AppSearchableSelect
          label="Client"
          placeholder="Select Client..."
          :options="clientOptions"
          :model-value="form.clientId ? [form.clientId] : []"
          :multi="false"
          @update:model-value="(ids) => (form.clientId = ids[0] ?? '')"
        />

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label :for="dateInputId" class="block">
            <span class="label-base">Date</span>
            <input :id="dateInputId" v-model="form.date" type="date" required class="input-base" />
          </label>

          <label :for="typeSelectId" class="block">
            <span class="label-base">Type</span>
            <select :id="typeSelectId" v-model="form.type" class="input-base">
              <option v-for="option in ENGAGEMENT_TYPES" :key="option" :value="option">
                {{ option }}
              </option>
            </select>
          </label>
        </div>

        <label :for="subjectInputId" class="block">
          <span class="label-base">Subject</span>
          <input
            :id="subjectInputId"
            v-model="form.subject"
            type="text"
            required
            placeholder="e.g. Q1 Strategy Sync"
            class="input-base"
          />
        </label>

        <label :for="externalInputId" class="block">
          <span class="label-base">External Attendees</span>
          <span class="relative block">
            <User
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="externalInputId"
              v-model="form.externalAttendeesText"
              type="text"
              placeholder="Names (comma separated)..."
              class="input-base ps-9"
            />
          </span>
        </label>

        <AppSearchableSelect
          label="Internal Attendees"
          placeholder="Search team members..."
          :options="staffOptions"
          :model-value="form.internalAttendeeIds"
          :multi="true"
          @update:model-value="(ids) => (form.internalAttendeeIds = ids)"
        />

        <label :for="notesInputId" class="block">
          <span class="label-base">Notes &amp; Summary</span>
          <textarea
            :id="notesInputId"
            v-model="form.notes"
            rows="4"
            required
            placeholder="What was discussed?"
            class="input-base"
          />
        </label>

        <label :for="actionItemsInputId" class="block">
          <span class="label-base">Follow-up Action Items</span>
          <span class="relative block">
            <CheckCircle
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="actionItemsInputId"
              v-model="form.actionItems"
              type="text"
              placeholder="Enter key next steps..."
              class="input-base ps-9"
            />
          </span>
        </label>
      </form>

      <template #footer>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            class="btn-secondary"
            :disabled="processing"
            @click="isModalOpen = false"
          >
            Cancel
          </button>
          <button :form="formId" type="submit" :disabled="processing" class="btn-primary">
            <AppLoader v-if="processing" :size="16" label="Logging" color-class="text-white" />
            <span>{{ processing ? 'Logging...' : 'Log Engagement' }}</span>
          </button>
        </div>
      </template>
    </AppModal>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import CrmTabs from '@/components/crm/CrmTabs.vue';
  import { Calendar, CheckCircle, Plus, Search, User } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useEngagements, type NewEngagementPayload } from '@/composables/useEngagements';
  import type { Engagement, EngagementType, SelectOption, Staff } from '@/types';
  import { formatDateKey, parseLocalDate } from '@/utils/date';

  const ENGAGEMENT_TYPES: EngagementType[] = ['Meeting', 'Call', 'Email', 'Workshop', 'Other'];

  const {
    clients,
    activeStaff,
    clientLookup,
    staffLookup,
    filteredEngagements,
    loading,
    processing,
    searchTerm,
    canAddEngagement,
    logEngagement,
  } = useEngagements();

  const searchInputId = useId();
  const formId = useId();
  const dateInputId = useId();
  const typeSelectId = useId();
  const subjectInputId = useId();
  const externalInputId = useId();
  const notesInputId = useId();
  const actionItemsInputId = useId();

  const isModalOpen = ref(false);
  const formError = ref<string | null>(null);
  const form = ref<NewEngagementPayload>({
    clientId: '',
    date: formatDateKey(new Date()),
    type: 'Meeting',
    subject: '',
    externalAttendeesText: '',
    internalAttendeeIds: [],
    notes: '',
    actionItems: '',
  });

  const clientOptions = computed<SelectOption[]>(() =>
    clients.value
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({ id: c.id, label: c.name, subLabel: c.type })),
  );

  const staffOptions = computed<SelectOption[]>(() =>
    activeStaff.value.map((s) => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle })),
  );

  const formatEngagementDate = (dateStr: string): string => {
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('en-GB');
  };

  const getAttendees = (eng: Engagement): Staff[] => {
    if (!Array.isArray(eng.internalAttendeeIds)) return [];
    return eng.internalAttendeeIds
      .map((id) => staffLookup.value.get(id))
      .filter((member): member is Staff => Boolean(member));
  };

  const openModal = (): void => {
    formError.value = null;
    form.value = {
      clientId: '',
      date: formatDateKey(new Date()),
      type: 'Meeting',
      subject: '',
      externalAttendeesText: '',
      internalAttendeeIds: [],
      notes: '',
      actionItems: '',
    };
    isModalOpen.value = true;
  };

  const handleSubmit = async (): Promise<void> => {
    formError.value = null;
    const result = await logEngagement({ ...form.value });
    if (result.ok) {
      isModalOpen.value = false;
    } else if (result.error) {
      formError.value = result.error;
    }
  };
</script>
