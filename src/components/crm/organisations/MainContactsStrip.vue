<template>
  <AppCard title="Main Contacts">
    <template v-if="canAdd" #action>
      <button type="button" class="btn-secondary px-3 py-1.5 text-xs" @click="emit('add')">
        <UserPlus class="h-3.5 w-3.5" aria-hidden="true" />
        <span>Add Person</span>
      </button>
    </template>
    <p v-if="people.length === 0" class="text-sm text-slate-500 italic">
      No main contacts flagged yet.
    </p>
    <ul v-else class="space-y-3">
      <li
        v-for="person in people"
        :key="person.id"
        class="group rounded-lg border border-slate-200 p-3 transition-colors hover:border-slate-300"
      >
        <div class="flex items-center gap-2">
          <Star
            class="motion-icon-wiggle h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
            aria-hidden="true"
          />
          <RouterLink
            :to="{ name: 'crm-person', params: { personId: person.id } }"
            class="crumb-link truncate text-sm font-bold text-slate-900"
          >
            {{ person.fullName }}
          </RouterLink>
          <AppTagIcons class="ms-auto" :tag-ids="person.tagIds" />
        </div>
        <p v-if="person.jobTitle" class="mt-0.5 text-xs font-medium text-slate-600">
          {{ person.jobTitle }}
        </p>
        <a
          v-if="person.email"
          :href="`mailto:${person.email}`"
          class="text-primary mt-1 block truncate text-xs hover:underline"
        >
          {{ person.email }}
        </a>
        <RecencyIndicator class="mt-1.5" :person="person" />
      </li>
    </ul>
  </AppCard>
</template>

<script setup lang="ts">
  import { Star, UserPlus } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import { RouterLink } from 'vue-router';
  import RecencyIndicator from '@/components/crm/people/RecencyIndicator.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Person } from '@/types';

  const props = withDefaults(defineProps<{ personIds: string[]; canAdd?: boolean }>(), {
    canAdd: false,
  });
  const emit = defineEmits<{ add: [] }>();
  const { personLookup } = storeToRefs(useCrmStore());

  const people = computed(() =>
    props.personIds.map((id) => personLookup.value.get(id)).filter((p): p is Person => Boolean(p)),
  );
</script>
