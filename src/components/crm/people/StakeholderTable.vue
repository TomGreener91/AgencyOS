<template>
  <div>
    <p
      v-if="stakeholders.length === 0"
      class="muted rounded-xl border border-dashed border-slate-300 p-6 text-center"
    >
      {{ emptyText }}
    </p>

    <template v-else>
      <table class="hidden w-full text-start text-sm md:table">
        <thead
          class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
        >
          <tr>
            <th scope="col" class="px-6 py-3.5 text-start">Name</th>
            <th v-if="showUnit" scope="col" class="px-6 py-3.5 text-start">Organisation</th>
            <th scope="col" class="px-6 py-3.5 text-start">Tier</th>
            <th scope="col" class="px-6 py-3.5 text-start">Stage</th>
            <th scope="col" class="px-6 py-3.5 text-start">Last touched</th>
            <th scope="col" class="px-6 py-3.5 text-start">Next step</th>
            <th scope="col" class="px-6 py-3.5 text-start">Owner</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr
            v-for="person in stakeholders"
            :key="person.id"
            class="group hover:bg-slate-50"
            :class="person.archived ? 'opacity-60' : ''"
          >
            <td class="px-6 py-4">
              <div class="flex items-center gap-2">
                <component
                  :is="linkable ? RouterLink : 'span'"
                  v-bind="
                    linkable
                      ? { to: { name: 'crm-person', params: { stakeholderId: person.id } } }
                      : {}
                  "
                  class="crumb-link font-semibold text-slate-900"
                >
                  {{ person.fullName }}
                </component>
                <Star
                  v-if="person.isMainContact"
                  class="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                  aria-label="Main contact"
                />
                <AppTagIcons :tag-ids="person.tagIds" />
              </div>
              <p v-if="person.jobTitle" class="text-xs text-slate-500">{{ person.jobTitle }}</p>
            </td>
            <td
              v-if="showUnit"
              class="max-w-xs truncate px-6 py-4 text-slate-600"
              :title="unitPath(person)"
            >
              {{ unitPath(person) }}
            </td>
            <td class="px-6 py-4">
              <span v-if="tierOf(person)" class="tag-chip" :class="tierClasses(person)">{{
                tierOf(person)?.name
              }}</span>
              <span v-else class="text-xs text-slate-500">Unscored</span>
            </td>
            <td class="px-6 py-4 text-slate-700">{{ stageName(person) ?? '—' }}</td>
            <td class="px-6 py-4"><RecencyIndicator :stakeholder="person" /></td>
            <td class="px-6 py-4">
              <span
                v-if="person.nextStepDueAt"
                :class="
                  isOverdue(person.nextStepDueAt, now)
                    ? 'font-semibold text-red-700'
                    : 'text-slate-700'
                "
              >
                {{ formatDate(person.nextStepDueAt, { withYear: false }) }}
              </span>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td class="px-6 py-4 text-slate-700">{{ staffName(person.ownerId) ?? '—' }}</td>
          </tr>
        </tbody>
      </table>

      <ul class="space-y-2 p-3 md:hidden">
        <li v-for="person in stakeholders" :key="person.id">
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
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import type { Stakeholder } from '@/types';
  import { isOverdue } from '@/utils/cadence';
  import { formatDate } from '@/utils/format';

  withDefaults(
    defineProps<{ stakeholders: Stakeholder[]; showUnit?: boolean; emptyText?: string }>(),
    { showUnit: true, emptyText: 'No people match these filters.' },
  );

  const router = useRouter();
  const now = new Date();
  const linkable = computed(() => router.hasRoute('crm-person'));
  const { unitPath, stageName, staffName, tierOf } = useStakeholderLabels();

  const tierClasses = (person: Stakeholder): string[] => {
    const styles = UI_COLOR_MAP[tierOf(person)?.color ?? 'gray'];
    return [styles.bg, styles.text];
  };
</script>
