<template>
  <AppLoadingScreen v-if="loading" message="Loading client directory..." />

  <AppPageLayout v-else>
    <template #header>
      <AppPageHeader
        title="Client Directory"
        description="Manage your clients, prospects, and professional network."
      >
        <template #actions>
          <button v-if="canCreateClient" type="button" class="btn-primary" @click="openAddModal">
            <Plus class="h-4 w-4" aria-hidden="true" />
            <span>Add Entity</span>
          </button>
        </template>
      </AppPageHeader>

      <div class="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label :for="searchInputId" class="relative block">
          <span class="sr-only">Search clients by name or email</span>
          <Search
            class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            :id="searchInputId"
            v-model="searchTerm"
            type="text"
            placeholder="Search clients..."
            class="input-base border-none bg-transparent py-2 ps-9 pe-3 focus:bg-slate-50"
          />
        </label>
      </div>
    </template>

    <div
      v-if="filteredClients.length === 0"
      class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-sm font-medium text-slate-600"
    >
      No clients found.
    </div>

    <div v-else class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      <AppCard
        v-for="client in filteredClients"
        :key="client.id"
        interactive
        class="group"
        @select="openClient(client.id)"
      >
        <div class="mb-4 flex items-start justify-between gap-3">
          <div
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            :class="
              client.type === 'Person' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
            "
            aria-hidden="true"
          >
            <User v-if="client.type === 'Person'" class="h-5 w-5" />
            <Building2 v-else class="h-5 w-5" />
          </div>

          <AppBadge :variant="client.status === 'Active' ? 'success' : 'neutral'">
            {{ client.status }}
          </AppBadge>
        </div>

        <h2 class="truncate text-lg font-bold text-slate-900 group-hover:text-blue-700">
          {{ client.name }}
        </h2>
        <p class="mt-1 text-xs font-medium text-slate-600">
          {{ client.type }} • {{ sectorLookup.get(client.sectorId)?.name ?? 'Unknown' }}
        </p>

        <div
          class="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600"
        >
          <Mail class="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
          <span class="truncate">{{ client.contactEmail }}</span>
        </div>
      </AppCard>
    </div>

    <AppModal
      :is-open="isModalOpen"
      title="Add CRM Entity"
      max-width="max-w-md"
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

        <fieldset class="space-y-2">
          <legend class="label-base">Entity Type</legend>
          <div class="grid grid-cols-2 gap-3">
            <label
              :for="companyTypeId"
              class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition-colors"
              :class="
                form.type === 'Company'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              "
            >
              <input
                :id="companyTypeId"
                v-model="form.type"
                type="radio"
                value="Company"
                class="sr-only"
              />
              <Building2 class="h-4 w-4" aria-hidden="true" />
              <span>Company</span>
            </label>

            <label
              :for="personTypeId"
              class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition-colors"
              :class="
                form.type === 'Person'
                  ? 'border-purple-600 bg-purple-50 text-purple-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              "
            >
              <input
                :id="personTypeId"
                v-model="form.type"
                type="radio"
                value="Person"
                class="sr-only"
              />
              <User class="h-4 w-4" aria-hidden="true" />
              <span>Person</span>
            </label>
          </div>
        </fieldset>

        <label :for="nameInputId" class="block">
          <span class="label-base">
            {{ form.type === 'Company' ? 'Legal Company Name' : 'Full Professional Name' }}
          </span>
          <span class="relative block">
            <User
              v-if="form.type === 'Person'"
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <Building2
              v-else
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="nameInputId"
              v-model="form.name"
              type="text"
              required
              :placeholder="form.type === 'Company' ? 'e.g. Acme Corp' : 'e.g. John Smith'"
              class="input-base ps-9"
            />
          </span>
        </label>

        <AppSearchableSelect
          label="Industry Sector"
          placeholder="Select Sector..."
          :options="sectorOptions"
          :model-value="form.sectorId ? [form.sectorId] : []"
          :multi="false"
          @update:model-value="(ids) => (form.sectorId = ids[0] ?? '')"
        />

        <label :for="emailInputId" class="block">
          <span class="label-base">Primary Contact Email</span>
          <span class="relative block">
            <Mail
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="emailInputId"
              v-model="form.contactEmail"
              type="email"
              required
              placeholder="email@example.com"
              class="input-base ps-9"
            />
          </span>
        </label>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label :for="phoneInputId" class="block">
            <span class="label-base">Phone Number</span>
            <span class="relative block">
              <Phone
                class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                :id="phoneInputId"
                v-model="form.phone"
                type="tel"
                placeholder="e.g. +44 20 7946 0958"
                class="input-base ps-9"
              />
            </span>
          </label>

          <label :for="websiteInputId" class="block">
            <span class="label-base">Website</span>
            <span class="relative block">
              <Globe
                class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                :id="websiteInputId"
                v-model="form.website"
                type="text"
                placeholder="e.g. www.example.com"
                class="input-base ps-9"
              />
            </span>
          </label>
        </div>

        <label :for="headquartersInputId" class="block">
          <span class="label-base">Headquarters</span>
          <span class="relative block">
            <MapPin
              class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              :id="headquartersInputId"
              v-model="form.headquarters"
              type="text"
              placeholder="e.g. London, UK"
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
            <AppLoader v-if="processing" :size="16" label="Creating" color-class="text-white" />
            <span>{{ processing ? 'Creating...' : 'Add to Network' }}</span>
          </button>
        </div>
      </template>
    </AppModal>
  </AppPageLayout>
</template>

<script setup lang="ts">
  import { Building2, Globe, Mail, MapPin, Phone, Plus, Search, User } from 'lucide-vue-next';
  import { computed, ref, useId } from 'vue';
  import { useRouter } from 'vue-router';
  import AppPageLayout from '@/components/shared/layout/AppPageLayout.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppLoadingScreen from '@/components/shared/ui/AppLoadingScreen.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppPageHeader from '@/components/shared/ui/AppPageHeader.vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { useCrm, type NewClientPayload } from '@/composables/useCrm';
  import type { SelectOption } from '@/types';

  const router = useRouter();
  const {
    activeSectors,
    sectorLookup,
    filteredClients,
    loading,
    processing,
    searchTerm,
    canCreateClient,
    createClient,
  } = useCrm();

  const searchInputId = useId();
  const formId = useId();
  const companyTypeId = useId();
  const personTypeId = useId();
  const nameInputId = useId();
  const emailInputId = useId();
  const phoneInputId = useId();
  const websiteInputId = useId();
  const headquartersInputId = useId();

  const isModalOpen = ref(false);
  const formError = ref<string | null>(null);
  const form = ref<NewClientPayload>({
    name: '',
    type: 'Company',
    sectorId: '',
    contactEmail: '',
    phone: '',
    website: '',
    headquarters: '',
  });

  const sectorOptions = computed<SelectOption[]>(() =>
    activeSectors.value.map((s) => ({ id: s.id, label: s.name })),
  );

  const openAddModal = (): void => {
    formError.value = null;
    form.value = {
      name: '',
      type: 'Company',
      sectorId: activeSectors.value[0]?.id ?? '',
      contactEmail: '',
      phone: '',
      website: '',
      headquarters: '',
    };
    isModalOpen.value = true;
  };

  const openClient = (clientId: string): void => {
    void router.push({ name: 'client-detail', params: { clientId } });
  };

  const handleSubmit = async (): Promise<void> => {
    formError.value = null;
    const result = await createClient({ ...form.value });
    if (result.ok) {
      isModalOpen.value = false;
    } else if (result.error) {
      formError.value = result.error;
    }
  };
</script>
