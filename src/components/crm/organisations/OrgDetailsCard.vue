<template>
  <AppCard :title="`${organisationLabel} Details`">
    <div class="space-y-4">
      <div v-for="row in rows" :key="row.label" class="flex items-start gap-3">
        <component
          :is="row.icon"
          class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
          aria-hidden="true"
        />
        <div class="min-w-0">
          <div class="text-xs font-medium text-slate-500">{{ row.label }}</div>
          <a
            v-if="row.href && row.value"
            :href="row.href"
            :target="row.external ? '_blank' : undefined"
            :rel="row.external ? 'noopener noreferrer' : undefined"
            class="text-primary block truncate text-sm font-medium break-all hover:underline"
          >
            {{ row.value }}
          </a>
          <div v-else-if="row.value" class="text-sm font-medium text-slate-900">
            {{ row.value }}
          </div>
          <div v-else class="text-sm text-slate-500 italic">Not set</div>
        </div>
      </div>
    </div>
    <dl
      v-if="hasFields"
      class="mt-4 space-y-2 rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-sm"
    >
      <CustomFieldList entity="organisation" :values="unit.fields" :unit-id="unit.id" />
    </dl>
    <hr class="my-4 border-slate-100" />
    <div class="rounded-lg border border-slate-200/80 bg-slate-50 p-3">
      <h3 class="mb-2 text-xs font-semibold tracking-wider text-slate-600 uppercase">
        Internal Owner(s)
      </h3>
      <div v-if="owners.length === 0" class="text-sm text-slate-500 italic">
        No internal owner assigned.
      </div>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="owner in owners" :key="owner.id" class="flex items-center gap-2.5">
          <div
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-indigo-100 text-xs font-bold text-indigo-700"
            aria-hidden="true"
          >
            {{ initials(owner.fullName) }}
          </div>
          <div class="min-w-0 text-xs">
            <p class="truncate font-bold text-slate-900">{{ owner.fullName }}</p>
            <p class="truncate text-slate-600">{{ owner.jobTitle }}</p>
          </div>
        </li>
      </ul>
    </div>
    <div class="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 p-3">
      <div class="mb-2 flex items-center justify-between gap-2">
        <h3 class="text-xs font-semibold tracking-wider text-slate-600 uppercase">
          Main Contact(s)
        </h3>
        <button
          v-if="canEditContacts"
          type="button"
          class="text-primary inline-flex items-center gap-1 text-xs font-semibold hover:underline"
          @click="contactsOpen = true"
        >
          <component :is="contacts.length ? Pencil : Plus" class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ contacts.length ? 'Edit' : 'Add' }}</span>
        </button>
      </div>
      <MainContactsModal
        :is-open="contactsOpen"
        :options="contactOptions"
        :selected-ids="mainContactIds"
        @close="contactsOpen = false"
        @save="saveContacts"
      />
      <div v-if="contacts.length === 0" class="text-sm text-slate-500 italic">
        No main contacts chosen yet.
      </div>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="person in contacts" :key="person.id" class="flex items-start gap-2.5">
          <div
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50"
            aria-hidden="true"
          >
            <Star class="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
          </div>
          <div class="min-w-0 flex-1 text-xs">
            <div class="flex items-center gap-2">
              <RouterLink
                :to="{ name: 'crm-person', params: { personId: person.id } }"
                class="crumb-link truncate font-bold text-slate-900"
              >
                {{ person.fullName }}
              </RouterLink>
              <AppTagIcons class="ms-auto" :tag-ids="person.tagIds" />
            </div>
            <p v-if="person.jobTitle" class="truncate text-slate-600">{{ person.jobTitle }}</p>
            <a
              v-if="person.email"
              :href="`mailto:${person.email}`"
              class="text-primary block truncate hover:underline"
            >
              {{ person.email }}
            </a>
            <RecencyIndicator class="mt-1" :person="person" />
          </div>
        </li>
      </ul>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
  import { Globe, Mail, MapPin, Pencil, Phone, Plus, Star } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, type Component } from 'vue';
  import { RouterLink } from 'vue-router';
  import CustomFieldList from '@/components/crm/fields/CustomFieldList.vue';
  import MainContactsModal from '@/components/crm/organisations/MainContactsModal.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCrmSettings } from '@/composables/useCrmSettings';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useStaffStore } from '@/stores/staff.store';
  import type { Organisation, Person, SelectOption, Staff } from '@/types';

  const props = withDefaults(
    defineProps<{
      unit: Organisation;
      mainContactIds?: string[];
      /** The people a main contact can be chosen from: this organisation's, not archived. */
      contactOptions?: SelectOption[];
      canEditContacts?: boolean;
    }>(),
    { mainContactIds: () => [], contactOptions: () => [], canEditContacts: false },
  );
  const emit = defineEmits<{ 'update:mainContacts': [ids: string[]] }>();

  const contactsOpen = ref(false);
  const saveContacts = (ids: string[]): void => {
    emit('update:mainContacts', ids);
    contactsOpen.value = false;
  };
  const { staffList } = storeToRefs(useStaffStore());
  const { personLookup } = storeToRefs(useCrmStore());

  const contacts = computed(() =>
    props.mainContactIds
      .map((id) => personLookup.value.get(id))
      .filter((p): p is Person => Boolean(p)),
  );
  const { crm } = useCrmSettings();

  const configLists = useConfigListsStore();
  const organisationLabel = computed(() => crm.value.organisationLabel);
  const hasFields = computed(() => configLists.fieldsForEntity('organisation').length > 0);

  const websiteHref = (raw?: string): string | undefined => {
    const value = raw?.trim();
    if (!value) return undefined;
    return /^https?:\/\//i.test(value) ? value : `https://${value}`;
  };

  const rows = computed<
    Array<{ label: string; value?: string; href?: string; external?: boolean; icon: Component }>
  >(() => [
    {
      label: 'Email Address',
      value: props.unit.contactEmail || undefined,
      href: props.unit.contactEmail ? `mailto:${props.unit.contactEmail}` : undefined,
      icon: Mail,
    },
    {
      label: 'Phone Number',
      value: props.unit.phone,
      href: props.unit.phone ? `tel:${props.unit.phone}` : undefined,
      icon: Phone,
    },
    {
      label: 'Website',
      value: props.unit.website,
      href: websiteHref(props.unit.website),
      external: true,
      icon: Globe,
    },
    { label: 'Headquarters', value: props.unit.headquarters, icon: MapPin },
  ]);

  const owners = computed(() =>
    props.unit.ownerIds
      .map((id) => staffList.value.find((s) => s.id === id))
      .filter((s): s is Staff => Boolean(s)),
  );

  const initials = (name: string): string =>
    name
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
</script>
