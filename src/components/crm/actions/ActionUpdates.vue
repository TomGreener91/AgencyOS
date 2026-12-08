<template>
  <section>
    <h3 class="label-base">Updates</h3>
    <p v-if="error" role="alert" class="text-sm font-medium text-red-700">{{ error }}</p>
    <p v-else-if="loading && !updates.length" class="muted">Loading updates…</p>
    <p v-else-if="!updates.length" class="muted">No updates yet.</p>
    <ol v-else class="space-y-3 border-s-2 border-slate-200 ps-4">
      <li v-for="item in updates" :key="item.id" class="relative">
        <span
          class="absolute -start-[23px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white"
          :class="DOT[item.kind]"
          aria-hidden="true"
        />
        <p class="text-xs text-slate-600">
          <span class="font-semibold text-slate-800">{{
            staffName(item.createdBy) ?? 'Someone'
          }}</span>
          {{ EVENT[item.kind] }}
          · {{ formatDate(item.createdAt) }}
        </p>
        <p v-if="item.body" class="mt-0.5 text-sm whitespace-pre-line text-slate-700">
          {{ item.body }}
        </p>
      </li>
    </ol>

    <form v-if="canAdd" class="mt-3 space-y-2" @submit.prevent="submit">
      <label :for="`${id}-update`" class="block">
        <span class="sr-only">Add an update</span>
        <textarea
          :id="`${id}-update`"
          v-model="draft"
          rows="2"
          class="input-base"
          placeholder="What has happened? e.g. Chased Robin, waiting on legal."
        />
      </label>
      <div class="flex justify-end">
        <button type="submit" class="btn-secondary group" :disabled="saving || !draft.trim()">
          <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
          <span>Add update</span>
        </button>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
  import { MessageSquarePlus } from 'lucide-vue-next';
  import { ref, toRef, useId } from 'vue';
  import { useActionUpdates } from '@/composables/useActionUpdates';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import type { ActionItem, ActionUpdateKind } from '@/types';
  import { formatDate } from '@/utils/format';

  const props = defineProps<{ action: ActionItem; canAdd: boolean }>();

  const DOT: Record<ActionUpdateKind, string> = {
    note: 'bg-slate-400',
    completed: 'bg-emerald-500',
    reopened: 'bg-amber-500',
  };
  const EVENT: Record<ActionUpdateKind, string> = {
    note: '',
    completed: 'marked it done',
    reopened: 'reopened it',
  };

  const id = useId();
  const draft = ref('');
  const { staffName } = usePersonLabels();
  const { updates, loading, error, saving, add } = useActionUpdates(toRef(props, 'action'));

  const submit = async (): Promise<void> => {
    if (await add(draft.value)) draft.value = '';
  };
</script>
