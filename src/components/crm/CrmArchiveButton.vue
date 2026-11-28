<template>
  <button
    type="button"
    class="btn-secondary group whitespace-nowrap"
    :class="{ 'px-2.5': compact }"
    :aria-label="compact ? actionLabel : undefined"
    :title="compact ? actionLabel : undefined"
    @click="confirmOpen = true"
  >
    <ArchiveRestore v-if="archived" class="motion-icon-pop h-4 w-4" aria-hidden="true" />
    <Archive v-else class="motion-icon-pop h-4 w-4" aria-hidden="true" />
    <span v-if="!compact">{{ archived ? 'Restore' : 'Archive' }}</span>
  </button>
  <AppConfirmModal
    :is-open="confirmOpen"
    :title="archived ? `Restore ${noun}` : `Archive ${noun}`"
    :message="archived ? `Restore “${name}”?` : `Archive “${name}”? ${archiveNote}`"
    :confirm-label="archived ? 'Restore' : 'Archive'"
    :variant="archived ? 'primary' : 'danger'"
    @confirm="confirm"
    @cancel="confirmOpen = false"
  />
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore } from 'lucide-vue-next';
  import { computed, ref } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';

  const props = defineProps<{
    archived: boolean;
    name: string;
    noun: string;
    archiveNote: string;
    compact?: boolean;
  }>();
  const emit = defineEmits<{ toggle: [] }>();

  const actionLabel = computed(() => `${props.archived ? 'Restore' : 'Archive'} ${props.noun}`);

  const confirmOpen = ref(false);

  const confirm = (): void => {
    confirmOpen.value = false;
    emit('toggle');
  };
</script>
