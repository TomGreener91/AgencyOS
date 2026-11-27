<template>
  <section aria-labelledby="main-contacts-heading">
    <h3 id="main-contacts-heading" class="mb-2 text-base">Main contacts</h3>
    <p v-if="people.length === 0" class="muted">No main contacts flagged yet.</p>
    <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <PersonCard v-for="person in people" :key="person.id" :person="person" />
    </div>
  </section>
</template>

<script setup lang="ts">
  import { storeToRefs } from 'pinia';
  import { computed } from 'vue';
  import PersonCard from '@/components/crm/organisations/PersonCard.vue';
  import { useCrmStore } from '@/stores/crm.store';
  import type { Stakeholder } from '@/types';

  const props = defineProps<{ stakeholderIds: string[] }>();
  const { stakeholderLookup } = storeToRefs(useCrmStore());

  const people = computed(() =>
    props.stakeholderIds
      .map((id) => stakeholderLookup.value.get(id))
      .filter((p): p is Stakeholder => Boolean(p)),
  );
</script>
