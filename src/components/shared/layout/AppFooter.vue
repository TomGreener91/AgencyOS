<template>
  <footer class="bg-background text-content-muted flex-none border-t border-slate-200 text-xs">
    <div
      class="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8"
    >
      <span class="font-mono">{{ brand.name }} v{{ version }}</span>
    </div>
  </footer>
</template>

<script setup lang="ts">
  import { appVersion as version, brand } from '@/branding';
</script>
