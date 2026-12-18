<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-slate-700">Global Feature Visibility</p>
        <p class="text-xs text-slate-600">
          Turn pages, tabs, metrics and page elements on or off for every user in this workspace.
        </p>
      </div>
      <div v-if="canManage" class="flex flex-wrap items-center gap-2">
        <AppButton
          variant="secondary"
          size="sm"
          :disabled="isSaving"
          @click="applyHideCrmCommercial"
        >
          Hide CRM Projects &amp; Revenue
        </AppButton>
        <AppButton variant="ghost" size="sm" :disabled="isSaving" @click="resetAllOn">
          Enable All
        </AppButton>
        <AppButton
          v-if="isDirty"
          variant="secondary"
          size="sm"
          :disabled="isSaving"
          @click="discard"
        >
          Discard
        </AppButton>
        <AppButton variant="primary" size="sm" :disabled="!isDirty || isSaving" @click="save">
          <AppLoader v-if="isSaving" :size="14" label="Saving" color-class="text-white" />
          <span>Save Changes</span>
        </AppButton>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <nav aria-label="Feature groups" class="space-y-1 lg:col-span-4 xl:col-span-3">
        <button
          v-for="group in groups"
          :key="group.id"
          type="button"
          class="focus-visible:ring-primary flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            selectedGroup === group.id
              ? 'border-blue-200 bg-blue-50 text-blue-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          "
          :aria-current="selectedGroup === group.id ? 'page' : undefined"
          @click="selectedGroup = group.id"
        >
          <span class="truncate">{{ group.label }}</span>
          <span
            class="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold"
            :class="
              groupCounts(group.id).enabled === groupCounts(group.id).total
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            "
          >
            {{ groupCounts(group.id).enabled }}/{{ groupCounts(group.id).total }}
          </span>
        </button>
      </nav>

      <AppCard
        class="lg:col-span-8 xl:col-span-9"
        :title="activeGroup.label"
        :description="activeGroup.description"
      >
        <div class="space-y-2">
          <div
            v-for="item in currentItems"
            :key="item.key"
            class="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3"
            :class="isParentOff(item.key) ? 'opacity-60' : ''"
          >
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <p :id="labelId(item.key)" class="text-sm font-semibold text-slate-900">
                  {{ item.label }}
                </p>
                <AppBadge :variant="KIND_BADGE[item.kind]">{{ KIND_LABEL[item.kind] }}</AppBadge>
                <AppBadge v-if="isParentOff(item.key)" variant="neutral">Hidden by parent</AppBadge>
              </div>
              <p v-if="item.description" class="mt-0.5 text-xs text-slate-600">
                {{ item.description }}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              :disabled="!canManage || isSaving || isParentOff(item.key)"
              :aria-checked="isEffectiveEnabled(item.key)"
              :aria-labelledby="labelId(item.key)"
              class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              :class="isEffectiveEnabled(item.key) ? 'bg-primary' : 'bg-slate-300'"
              @click="toggleFeature(item.key)"
            >
              <span
                class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                :class="
                  isEffectiveEnabled(item.key)
                    ? 'translate-x-5 rtl:-translate-x-5'
                    : 'translate-x-0'
                "
              />
            </button>
          </div>
        </div>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useId } from 'vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { useAdminFeatures } from '@/composables/useAdminFeatures';
  import type { FeatureKind } from '@/constants/features';

  defineProps<{ canManage: boolean }>();

  const KIND_LABEL: Record<FeatureKind, string> = {
    page: 'Page',
    tab: 'Tab',
    metric: 'Metric',
    element: 'Element',
  };
  const KIND_BADGE: Record<FeatureKind, 'blue' | 'purple' | 'info' | 'neutral'> = {
    page: 'blue',
    tab: 'purple',
    metric: 'info',
    element: 'neutral',
  };

  const idPrefix = useId();
  const labelId = (key: string): string => `${idPrefix}-${key}`;

  const {
    groups,
    selectedGroup,
    activeGroup,
    currentItems,
    isDirty,
    isSaving,
    groupCounts,
    isParentOff,
    isEffectiveEnabled,
    toggleFeature,
    applyHideCrmCommercial,
    resetAllOn,
    discard,
    save,
  } = useAdminFeatures();
</script>
