<template>
  <AppCard title="Contact Details">
    <div class="space-y-4">
      <div v-for="row in rows" :key="row.label" class="flex items-start gap-3">
        <component
          :is="row.icon"
          class="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
          aria-hidden="true"
        />
        <div class="min-w-0">
          <div class="text-xs font-medium text-slate-500">{{ row.label }}</div>
          <RouterLink
            v-if="row.route"
            :to="row.route"
            class="text-primary block text-sm font-medium hover:underline"
          >
            {{ row.value }}
          </RouterLink>
          <a
            v-else-if="row.href && row.value"
            :href="row.href"
            :target="row.external ? '_blank' : undefined"
            :rel="row.external ? 'noopener noreferrer' : undefined"
            class="text-primary block truncate text-sm font-medium hover:underline"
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
    <hr class="my-4 border-slate-100" />
    <dl class="space-y-2 rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-sm">
      <div class="flex justify-between gap-2">
        <dt class="text-slate-600">Primary owner</dt>
        <dd class="font-semibold text-slate-900">
          {{ staffName(person.ownerId) ?? 'Unassigned' }}
        </dd>
      </div>
      <div v-if="supporting" class="flex justify-between gap-2">
        <dt class="text-slate-600">Secondary owners</dt>
        <dd class="text-end font-medium text-slate-800">{{ supporting }}</dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-slate-600">Contact frequency</dt>
        <dd class="font-medium text-slate-800">
          {{ person.cadence ? CADENCE_LABELS[person.cadence] : 'Workspace default' }}
        </dd>
      </div>
      <div class="flex justify-between gap-2">
        <dt class="text-slate-600">Last touched</dt>
        <dd><RecencyIndicator :person="person" /></dd>
      </div>
      <div v-if="person.nextStepDueAt" class="flex justify-between gap-2">
        <dt class="text-slate-600">Next step due</dt>
        <dd
          class="font-medium"
          :class="isOverdue(person.nextStepDueAt, now) ? 'text-red-700' : 'text-slate-800'"
        >
          {{ formatDate(person.nextStepDueAt) }}
        </dd>
      </div>
      <CustomFieldList entity="person" :values="person.fields" />
    </dl>
  </AppCard>
</template>

<script setup lang="ts">
  import { Building2, Link2, Mail, Phone } from 'lucide-vue-next';
  import { computed, type Component } from 'vue';
  import { RouterLink, type RouteLocationRaw } from 'vue-router';
  import CustomFieldList from '@/components/crm/fields/CustomFieldList.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import type { Person } from '@/types';
  import { CADENCE_LABELS, isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ person: Person }>();
  const { unitPath, staffName } = usePersonLabels();
  const now = new Date();

  const supporting = computed(() =>
    props.person.supportingOwnerIds
      .map((id) => staffName(id))
      .filter(Boolean)
      .join(', '),
  );

  const rows = computed<
    Array<{
      label: string;
      value?: string;
      href?: string;
      route?: RouteLocationRaw;
      external?: boolean;
      icon: Component;
    }>
  >(() => [
    {
      label: 'Organisation',
      value: unitPath(props.person),
      route: {
        name: 'organisation-detail',
        params: { organisationId: props.person.organisationId },
      },
      icon: Building2,
    },
    {
      label: 'Email Address',
      value: props.person.email,
      href: props.person.email ? `mailto:${props.person.email}` : undefined,
      icon: Mail,
    },
    {
      label: 'Phone Number',
      value: props.person.phone,
      href: props.person.phone ? `tel:${props.person.phone}` : undefined,
      icon: Phone,
    },
    {
      label: 'Profile',
      value: props.person.profileUrl,
      href: props.person.profileUrl,
      external: true,
      icon: Link2,
    },
  ]);
</script>
