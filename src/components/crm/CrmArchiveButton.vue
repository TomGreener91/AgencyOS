<template>
  <button type="button" class="btn-secondary group" @click="confirmOpen = true">
    <ArchiveRestore v-if="archived" class="motion-icon-pop h-4 w-4" aria-hidden="true" />
    <Archive v-else class="motion-icon-pop h-4 w-4" aria-hidden="true" />
    <span>{{ archived ? 'Restore' : 'Archive' }}</span>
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
  import { ref } from 'vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';

  defineProps<{ archived: boolean; name: string; noun: string; archiveNote: string }>();
  const emit = defineEmits<{ toggle: [] }>();

  const confirmOpen = ref(false);

  const confirm = (): void => {
    confirmOpen.value = false;
    emit('toggle');
  };
</script>
