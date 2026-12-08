<template>
  <div class="@container">
    <p
      v-if="people.length === 0"
      class="muted rounded-xl border border-dashed border-slate-300 p-6 text-center"
    >
      {{ emptyText }}
    </p>

    <template v-else>
      <table class="hidden w-full text-start text-sm @2xl:table">
        <thead
          class="border-b border-slate-200 bg-slate-50 text-xs font-semibold whitespace-nowrap text-slate-600 uppercase"
        >
          <tr>
            <th scope="col" class="px-6 py-3 text-start">Name</th>
            <th v-if="showUnit" scope="col" class="px-4 py-3 text-start">Organisation</th>
            <th scope="col" class="px-4 py-3 text-start">Levels</th>
            <th scope="col" class="px-4 py-3 text-start">Contact</th>
            <th scope="col" class="px-6 py-3 text-start">Owner</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr
            v-for="person in people"
            :key="person.id"
            class="group align-middle hover:bg-slate-50"
            :class="person.archived ? 'opacity-60' : ''"
          >
            <td class="w-full max-w-0 px-6 py-3.5">
              <div class="flex min-w-0 items-center gap-2">
                <component
                  :is="linkable ? RouterLink : 'span'"
                  v-bind="
                    linkable ? { to: { name: 'crm-person', params: { personId: person.id } } } : {}
                  "
                  class="crumb-link truncate font-semibold whitespace-nowrap text-slate-900"
                  :title="person.fullName"
                >
                  {{ person.fullName }}
                </component>
                <Star
                  v-if="showMainContact && person.isMainContact"
                  class="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                  aria-label="Main contact"
                />
                <AppTagIcons class="shrink-0" :tag-ids="person.tagIds" :max="3" />
              </div>
              <p
                v-if="person.jobTitle"
                class="truncate text-xs text-slate-500"
                :title="person.jobTitle"
              >
                {{ person.jobTitle }}
              </p>
            </td>
            <td
              v-if="showUnit"
              class="max-w-48 truncate px-4 py-3.5 text-slate-600"
              :title="unitPath(person)"
            >
              {{ unitPath(person) }}
            </td>
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="flex flex-col gap-1">
                <LevelDots kind="relationship" :value="person.relationshipLevel" show-name />
                <LevelDots kind="importance" :value="person.importanceLevel" show-name />
              </div>
            </td>
            <td class="px-4 py-3.5 whitespace-nowrap">
              <div class="flex flex-col gap-1">
                <RecencyIndicator :person="person" />
                <span
                  v-if="person.nextStepDueAt"
                  class="text-xs"
                  :class="
                    isOverdue(person.nextStepDueAt, now)
                      ? 'font-semibold text-red-700'
                      : 'text-slate-600'
                  "
                >
                  Next: {{ formatDate(person.nextStepDueAt, { withYear: false }) }}
                </span>
                <span v-else class="text-xs text-slate-400">No next step</span>
              </div>
            </td>
            <td class="px-6 py-3.5 whitespace-nowrap text-slate-700">
              {{ staffName(person.ownerId) ?? '—' }}
            </td>
          </tr>
        </tbody>
      </table>

      <ul class="space-y-2 p-3 @2xl:hidden">
        <li v-for="person in people" :key="person.id">
          <PersonCard :person="person" />
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { Star } from 'lucide-vue-next';
  import { computed } from 'vue';
  import { RouterLink, useRouter } from 'vue-router';
  import PersonCard from '@/components/crm/organisations/PersonCard.vue';
  import LevelDots from '@/components/crm/levels/LevelDots.vue';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import type { Person } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  withDefaults(
    defineProps<{
      people: Person[];
      showUnit?: boolean;
      emptyText?: string;
      /** Star main contacts: only the organisation page shows them. */
      showMainContact?: boolean;
    }>(),
    {
      showUnit: true,
      showMainContact: false,
      emptyText: 'No people match these filters.',
    },
  );

  const router = useRouter();
  const now = new Date();
  const linkable = computed(() => router.hasRoute('crm-person'));
  const { unitPath, staffName } = usePersonLabels();
</script>
