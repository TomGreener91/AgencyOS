<template>
  <div>
    <div class="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <RouterLink
        :to="backTo"
        class="focus-visible:ring-primary inline-flex items-center gap-1.5 rounded text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900 focus-visible:ring-2 focus-visible:outline-none"
      >
        <ArrowLeft class="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
        <span>{{ backLabel }}</span>
      </RouterLink>
      <slot name="breadcrumbs" />
    </div>

    <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
      <div class="flex min-w-0 items-start gap-3.5">
        <slot name="leading" />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="truncate">{{ title }}</h1>
            <slot name="title-suffix" />
          </div>
          <div v-if="$slots.meta" class="mt-1.5 flex flex-wrap items-center gap-2">
            <slot name="meta" />
          </div>
        </div>
      </div>

      <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>

    <div v-if="$slots.tabs" class="mt-4">
      <slot name="tabs" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ArrowLeft } from 'lucide-vue-next';
  import { RouterLink, type RouteLocationRaw } from 'vue-router';

  defineProps<{
    title: string;
    backTo: RouteLocationRaw;
    backLabel: string;
  }>();
</script>
