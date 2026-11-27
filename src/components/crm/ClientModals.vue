<template>
  <!-- 1. Edit Client Modal -->
  <AppModal
    :is-open="isEditClientOpen"
    title="Edit Client"
    max-width="max-w-xl"
    :close-on-backdrop="!processing"
    @close="emit('closeEditClient')"
  >
    <form :id="editFormId" class="space-y-4" @submit.prevent="submitEditClient">
      <div
        v-if="editError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ editError }}
      </div>

      <label :for="editNameId" class="block">
        <span class="label-base">
          {{ client?.type === 'Company' ? 'Company Name' : 'Full Name' }}
        </span>
        <input :id="editNameId" v-model="editForm.name" type="text" required class="input-base" />
      </label>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AppSearchableSelect
          label="Sector"
          placeholder="Select sector..."
          :options="sectorOptions"
          :model-value="editForm.sectorId ? [editForm.sectorId] : []"
          :multi="false"
          @update:model-value="(ids) => (editForm.sectorId = ids[0] ?? '')"
        />

        <label :for="editStatusId" class="block">
          <span class="label-base">Status</span>
          <select :id="editStatusId" v-model="editForm.status" class="input-base">
            <option value="Active">Active</option>
            <option value="Prospect">Prospect</option>
          </select>
        </label>
      </div>

      <label :for="editEmailId" class="block">
        <span class="label-base">Contact Email</span>
        <input
          :id="editEmailId"
          v-model="editForm.contactEmail"
          type="email"
          required
          class="input-base"
        />
      </label>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="editPhoneId" class="block">
          <span class="label-base">Phone Number</span>
          <input
            :id="editPhoneId"
            v-model="editForm.phone"
            type="tel"
            placeholder="e.g. +44 20 7946 0958"
            class="input-base"
          />
        </label>

        <label :for="editWebsiteId" class="block">
          <span class="label-base">Website</span>
          <input
            :id="editWebsiteId"
            v-model="editForm.website"
            type="text"
            placeholder="e.g. www.example.com"
            class="input-base"
          />
        </label>
      </div>

      <label :for="editHeadquartersId" class="block">
        <span class="label-base">Headquarters</span>
        <input
          :id="editHeadquartersId"
          v-model="editForm.headquarters"
          type="text"
          placeholder="e.g. London, UK"
          class="input-base"
        />
      </label>

      <div class="space-y-1">
        <AppSearchableSelect
          label="Internal Owner(s)"
          placeholder="Select account owners..."
          :options="staffOptions"
          :model-value="editForm.ownerIds"
          :multi="true"
          @update:model-value="(ids) => (editForm.ownerIds = ids)"
        />
        <p class="text-xs text-slate-600">Select staff members responsible for this account.</p>
      </div>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn-secondary"
          :disabled="processing"
          @click="emit('closeEditClient')"
        >
          Cancel
        </button>
        <button :form="editFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
          <span>{{ processing ? 'Saving...' : 'Save Changes' }}</span>
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 2. Create Opportunity Modal -->
  <AppModal
    :is-open="isOpportunityOpen"
    title="Create Opportunity"
    max-width="max-w-md"
    :close-on-backdrop="!processing"
    @close="emit('closeOpportunity')"
  >
    <form :id="oppFormId" class="space-y-4" @submit.prevent="submitOpportunity">
      <div
        v-if="oppError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ oppError }}
      </div>

      <label :for="oppNameId" class="block">
        <span class="label-base">Opportunity Name</span>
        <input
          :id="oppNameId"
          v-model="oppForm.name"
          type="text"
          required
          placeholder="e.g. Q1 Marketing Campaign"
          class="input-base"
        />
      </label>

      <label :for="oppDescId" class="block">
        <span class="label-base">Description</span>
        <textarea
          :id="oppDescId"
          v-model="oppForm.description"
          rows="3"
          placeholder="Brief details about the project scope..."
          class="input-base"
        />
      </label>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="oppStartId" class="block">
          <span class="label-base">Est. Start</span>
          <input
            :id="oppStartId"
            v-model="oppForm.startDate"
            type="date"
            required
            class="input-base"
          />
        </label>

        <label :for="oppEndId" class="block">
          <span class="label-base">Target End</span>
          <input :id="oppEndId" v-model="oppForm.dueDate" type="date" class="input-base" />
        </label>
      </div>

      <label :for="oppBudgetId" class="block">
        <span class="label-base">Estimated Budget (£)</span>
        <input
          :id="oppBudgetId"
          v-model.number="oppForm.estimatedBudgetValue"
          type="number"
          min="0"
          step="100"
          class="input-base"
        />
      </label>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn-secondary"
          :disabled="processing"
          @click="emit('closeOpportunity')"
        >
          Cancel
        </button>
        <button :form="oppFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Creating" color-class="text-white" />
          <Plus v-else class="h-4 w-4" aria-hidden="true" />
          <span>{{ processing ? 'Creating...' : 'Create Lead' }}</span>
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 3. Log Engagement Modal -->
  <AppModal
    :is-open="isEngagementOpen"
    title="Log Engagement"
    max-width="max-w-lg"
    :close-on-backdrop="!processing"
    @close="emit('closeEngagement')"
  >
    <form :id="engFormId" class="space-y-4" @submit.prevent="submitEngagement">
      <div
        v-if="engError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ engError }}
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label :for="engDateId" class="block">
          <span class="label-base">Date</span>
          <input :id="engDateId" v-model="engForm.date" type="date" required class="input-base" />
        </label>

        <label :for="engTypeId" class="block">
          <span class="label-base">Type</span>
          <select :id="engTypeId" v-model="engForm.type" class="input-base">
            <option v-for="t in ENGAGEMENT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
        </label>
      </div>

      <label :for="engSubjectId" class="block">
        <span class="label-base">Subject / Reference</span>
        <input
          :id="engSubjectId"
          v-model="engForm.subject"
          type="text"
          required
          placeholder="e.g. Q1 Strategy Sync"
          class="input-base"
        />
      </label>

      <div class="space-y-2">
        <AppSearchableSelect
          v-if="contactOptions.length > 0"
          label="Client Side Attendees"
          placeholder="Select key contacts..."
          :options="contactOptions"
          :model-value="engForm.selectedContactNames"
          :multi="true"
          @update:model-value="(names) => (engForm.selectedContactNames = names)"
        />
        <label :for="engExternalId" class="block">
          <span class="label-base">
            {{
              contactOptions.length > 0 ? 'Additional External Attendees' : 'Client Side Attendees'
            }}
          </span>
          <input
            :id="engExternalId"
            v-model="engForm.manualExternalNames"
            type="text"
            placeholder="Other names (comma separated)..."
            class="input-base"
          />
        </label>
      </div>

      <AppSearchableSelect
        label="Internal Host(s)"
        placeholder="Select team members..."
        :options="staffOptions"
        :model-value="engForm.internalAttendeeIds"
        :multi="true"
        @update:model-value="(ids) => (engForm.internalAttendeeIds = ids)"
      />

      <label :for="engNotesId" class="block">
        <span class="label-base">Meeting Notes / Summary</span>
        <textarea
          :id="engNotesId"
          v-model="engForm.notes"
          rows="4"
          required
          placeholder="Summarize key points..."
          class="input-base"
        />
      </label>

      <label :for="engActionId" class="block">
        <span class="label-base">Agreed Action Items</span>
        <input
          :id="engActionId"
          v-model="engForm.actionItems"
          type="text"
          placeholder="e.g. Send quote by Friday"
          class="input-base"
        />
      </label>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn-secondary"
          :disabled="processing"
          @click="emit('closeEngagement')"
        >
          Cancel
        </button>
        <button :form="engFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Logging" color-class="text-white" />
          <span>{{ processing ? 'Logging...' : 'Record History' }}</span>
        </button>
      </div>
    </template>
  </AppModal>

  <!-- 4. Add / Edit Contact Modal -->
  <AppModal
    :is-open="isContactOpen"
    :title="editingContact ? 'Edit Contact' : 'Add New Contact'"
    max-width="max-w-md"
    :close-on-backdrop="!processing"
    @close="emit('closeContact')"
  >
    <form :id="contactFormId" class="space-y-4" @submit.prevent="submitContact">
      <div
        v-if="contactError"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ contactError }}
      </div>

      <label :for="contactNameId" class="block">
        <span class="label-base">Full Name</span>
        <input
          :id="contactNameId"
          v-model="contactForm.name"
          type="text"
          required
          placeholder="e.g. Sarah Jenkins"
          class="input-base"
        />
      </label>

      <label :for="contactRoleId" class="block">
        <span class="label-base">Professional Role</span>
        <input
          :id="contactRoleId"
          v-model="contactForm.role"
          type="text"
          required
          placeholder="e.g. CTO / Head of Marketing"
          class="input-base"
        />
      </label>

      <label :for="contactEmailId" class="block">
        <span class="label-base">Email Address</span>
        <input
          :id="contactEmailId"
          v-model="contactForm.email"
          type="email"
          required
          placeholder="s.jenkins@client.com"
          class="input-base"
        />
      </label>

      <label :for="contactPhoneId" class="block">
        <span class="label-base">Direct Phone (Optional)</span>
        <input
          :id="contactPhoneId"
          v-model="contactForm.phone"
          type="tel"
          placeholder="+44 (0) ..."
          class="input-base"
        />
      </label>

      <label
        :for="contactPrimaryId"
        class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
      >
        <input
          :id="contactPrimaryId"
          v-model="contactForm.isPrimary"
          type="checkbox"
          class="text-primary focus:ring-primary mt-0.5 h-4 w-4 rounded border-slate-300"
        />
        <span>
          <span class="block text-sm font-bold text-slate-900">Primary Contact</span>
          <span class="block text-xs text-slate-600"> Main point of contact for this entity. </span>
        </span>
      </label>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn-secondary"
          :disabled="processing"
          @click="emit('closeContact')"
        >
          Cancel
        </button>
        <button :form="contactFormId" type="submit" :disabled="processing" class="btn-primary">
          <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
          <span>
            {{ processing ? 'Saving...' : editingContact ? 'Update Contact' : 'Register Contact' }}
          </span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Plus } from 'lucide-vue-next';
  import { computed, ref, useId, watch } from 'vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import type {
    ClientEngagementPayload,
    ContactFormPayload,
    CreateOpportunityPayload,
    EditClientPayload,
  } from '@/composables/useClientDetail';
  import type { Client, ClientContact, EngagementType, Sector, SelectOption, Staff } from '@/types';

  const props = defineProps<{
    client: Client | null;
    activeSectors: Sector[];
    activeStaff: Staff[];
    activeContacts: ClientContact[];
    defaultToday: string;
    processing: boolean;
    isEditClientOpen: boolean;
    isOpportunityOpen: boolean;
    isEngagementOpen: boolean;
    isContactOpen: boolean;
    editingContact: ClientContact | null;
    onSaveClient: (payload: EditClientPayload) => Promise<{ ok: boolean; error?: string }>;
    onCreateOpportunity: (
      payload: CreateOpportunityPayload,
    ) => Promise<{ ok: boolean; error?: string }>;
    onLogEngagement: (payload: ClientEngagementPayload) => Promise<{ ok: boolean; error?: string }>;
    onSaveContact: (
      payload: ContactFormPayload,
      editingContact: ClientContact | null,
    ) => Promise<{ ok: boolean; error?: string }>;
  }>();

  const emit = defineEmits<{
    closeEditClient: [];
    closeOpportunity: [];
    closeEngagement: [];
    closeContact: [];
  }>();

  const ENGAGEMENT_TYPES: EngagementType[] = ['Meeting', 'Call', 'Email', 'Workshop', 'Other'];

  const editFormId = useId();
  const editNameId = useId();
  const editStatusId = useId();
  const editEmailId = useId();
  const editPhoneId = useId();
  const editWebsiteId = useId();
  const editHeadquartersId = useId();

  const oppFormId = useId();
  const oppNameId = useId();
  const oppDescId = useId();
  const oppStartId = useId();
  const oppEndId = useId();
  const oppBudgetId = useId();

  const engFormId = useId();
  const engDateId = useId();
  const engTypeId = useId();
  const engSubjectId = useId();
  const engExternalId = useId();
  const engNotesId = useId();
  const engActionId = useId();

  const contactFormId = useId();
  const contactNameId = useId();
  const contactRoleId = useId();
  const contactEmailId = useId();
  const contactPhoneId = useId();
  const contactPrimaryId = useId();

  const editError = ref<string | null>(null);
  const oppError = ref<string | null>(null);
  const engError = ref<string | null>(null);
  const contactError = ref<string | null>(null);

  const editForm = ref<EditClientPayload>({
    name: '',
    sectorId: '',
    status: 'Prospect',
    contactEmail: '',
    phone: '',
    website: '',
    headquarters: '',
    ownerIds: [],
  });

  const oppForm = ref<CreateOpportunityPayload>({
    name: '',
    description: '',
    startDate: props.defaultToday,
    dueDate: '',
    estimatedBudgetValue: 0,
  });

  const engForm = ref<ClientEngagementPayload>({
    date: props.defaultToday,
    type: 'Meeting',
    subject: '',
    selectedContactNames: [],
    manualExternalNames: '',
    internalAttendeeIds: [],
    notes: '',
    actionItems: '',
  });

  const contactForm = ref<ContactFormPayload>({
    name: '',
    role: '',
    email: '',
    phone: '',
    isPrimary: false,
  });

  const sectorOptions = computed<SelectOption[]>(() =>
    props.activeSectors.map((s) => ({ id: s.id, label: s.name })),
  );

  const staffOptions = computed<SelectOption[]>(() =>
    props.activeStaff.map((s) => ({ id: s.id, label: s.fullName, subLabel: s.jobTitle })),
  );

  const contactOptions = computed<SelectOption[]>(() =>
    props.activeContacts.map((c) => ({ id: c.name, label: c.name, subLabel: c.role })),
  );

  watch(
    () => props.isEditClientOpen,
    (open) => {
      if (!open || !props.client) return;
      editError.value = null;
      editForm.value = {
        name: props.client.name,
        sectorId: props.client.sectorId,
        status: props.client.status,
        contactEmail: props.client.contactEmail,
        phone: props.client.phone ?? '',
        website: props.client.website ?? '',
        headquarters: props.client.headquarters ?? '',
        ownerIds: [...(props.client.ownerIds ?? [])],
      };
    },
  );

  watch(
    () => props.isOpportunityOpen,
    (open) => {
      if (!open) return;
      oppError.value = null;
      oppForm.value = {
        name: '',
        description: '',
        startDate: props.defaultToday,
        dueDate: '',
        estimatedBudgetValue: 0,
      };
    },
  );

  watch(
    () => props.isEngagementOpen,
    (open) => {
      if (!open) return;
      engError.value = null;
      engForm.value = {
        date: props.defaultToday,
        type: 'Meeting',
        subject: '',
        selectedContactNames: [],
        manualExternalNames: '',
        internalAttendeeIds: [],
        notes: '',
        actionItems: '',
      };
    },
  );

  watch(
    () => [props.isContactOpen, props.editingContact] as const,
    ([open, editing]) => {
      if (!open) return;
      contactError.value = null;
      if (editing) {
        contactForm.value = {
          name: editing.name,
          role: editing.role,
          email: editing.email,
          phone: editing.phone ?? '',
          isPrimary: editing.isPrimary,
        };
      } else {
        contactForm.value = {
          name: '',
          role: '',
          email: '',
          phone: '',
          isPrimary: false,
        };
      }
    },
  );

  const submitEditClient = async (): Promise<void> => {
    editError.value = null;
    const res = await props.onSaveClient({ ...editForm.value });
    if (res.ok) emit('closeEditClient');
    else if (res.error) editError.value = res.error;
  };

  const submitOpportunity = async (): Promise<void> => {
    oppError.value = null;
    const res = await props.onCreateOpportunity({
      ...oppForm.value,
      estimatedBudgetValue: Number(oppForm.value.estimatedBudgetValue) || 0,
    });
    if (res.ok) emit('closeOpportunity');
    else if (res.error) oppError.value = res.error;
  };

  const submitEngagement = async (): Promise<void> => {
    engError.value = null;
    const res = await props.onLogEngagement({ ...engForm.value });
    if (res.ok) emit('closeEngagement');
    else if (res.error) engError.value = res.error;
  };

  const submitContact = async (): Promise<void> => {
    contactError.value = null;
    const res = await props.onSaveContact({ ...contactForm.value }, props.editingContact);
    if (res.ok) emit('closeContact');
    else if (res.error) contactError.value = res.error;
  };
</script>
