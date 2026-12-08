<template>
  <div class="@container rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-6">
      <div class="flex min-w-80 flex-1 items-center gap-4">
        <div
          class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
          :class="avatarClass"
          aria-hidden="true"
        >
          <slot name="avatar" />
        </div>
        <div class="min-w-0">
          <div class="flex min-w-0 items-center gap-2">
            <h1 class="truncate" :title="title">{{ title }}</h1>
            <slot name="title-extra" />
          </div>
          <p
            v-if="subtitle"
            class="mt-1 truncate text-sm font-medium text-slate-600"
            :title="subtitle"
          >
            {{ subtitle }}
          </p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 whitespace-nowrap">
        <slot name="actions" />
      </div>
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-6 py-3"
    >
      <div
        class="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600"
      >
        <slot name="meta" />
        <span v-if="lastTouchedAt !== undefined" class="inline-flex items-center gap-1.5">
          <Clock class="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span>
            Last touched
            <span class="font-semibold text-slate-800">
              {{ lastTouchedAt ? formatDate(lastTouchedAt) : 'never' }}
            </span>
          </span>
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <slot name="toolbar" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { Clock } from 'lucide-vue-next';
  import { formatDate } from '@/utils/format';

  withDefaults(
    defineProps<{
      title: string;
      subtitle?: string;
      /** Colours of the avatar box, e.g. 'bg-purple-50 text-purple-700'. */
      avatarClass?: string;
      /** Shown in the fact line; an empty string reads "never", undefined hides it. */
      lastTouchedAt?: string;
    }>(),
    { subtitle: undefined, avatarClass: 'bg-slate-100 text-slate-700', lastTouchedAt: undefined },
  );
</script>
