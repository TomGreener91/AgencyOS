<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-slate-700">Global Feature Visibility</p>
        <p class="text-xs text-slate-600">
          Turn pages, tabs, metrics and elements on or off for every user in this workspace.
        </p>
      </div>
      <div v-if="canManage" class="flex flex-wrap items-center gap-2">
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
      <!-- Tier 1: Pages -->
      <nav aria-label="Workspace pages" class="space-y-1 lg:col-span-4 xl:col-span-3">
        <button
          v-for="page in pages"
          :key="page.id"
          type="button"
          class="focus-visible:ring-primary flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            selectedPageId === page.id
              ? 'border-blue-200 bg-blue-50 text-blue-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          "
          :aria-current="selectedPageId === page.id ? 'page' : undefined"
          @click="selectPage(page.id)"
        >
          <span class="flex min-w-0 items-center gap-2.5">
            <component
              :is="page.icon"
              class="h-4 w-4 shrink-0"
              :class="selectedPageId === page.id ? 'text-primary' : 'text-slate-500'"
              aria-hidden="true"
            />
            <span class="truncate">{{ page.label }}</span>
          </span>

          <span
            class="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold"
            :class="
              !pageStatus(page).isPageOn
                ? 'bg-slate-100 text-slate-600'
                : pageStatus(page).total === 0 ||
                    pageStatus(page).enabled === pageStatus(page).total
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
            "
          >
            {{
              !pageStatus(page).isPageOn
                ? 'Off'
                : pageStatus(page).total === 0
                  ? 'On'
                  : `${pageStatus(page).enabled}/${pageStatus(page).total}`
            }}
          </span>
        </button>
      </nav>

      <!-- Tier 2 & 3: Selected Page -> Sections/Tabs -> Items -->
      <div class="space-y-4 lg:col-span-8 xl:col-span-9">
        <AppCard>
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex min-w-0 items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"
                aria-hidden="true"
              >
                <component :is="activePage.icon" class="h-5 w-5" />
              </div>
              <div class="min-w-0">
                <h2 :id="pageHeadingId" class="text-base font-bold text-slate-900">
                  {{ activePage.label }}
                </h2>
                <p class="mt-0.5 text-xs text-slate-600">{{ activePage.description }}</p>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <AppBadge v-if="!activePage.toggleKey" variant="success">Always Visible</AppBadge>
              <template v-else>
                <span class="text-xs font-semibold text-slate-600">
                  {{ isEffectiveEnabled(activePage.toggleKey) ? 'Page Enabled' : 'Page Hidden' }}
                </span>
                <button
                  type="button"
                  role="switch"
                  :disabled="!canManage || isSaving"
                  :aria-checked="isEffectiveEnabled(activePage.toggleKey)"
                  :aria-labelledby="pageHeadingId"
                  class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  :class="isEffectiveEnabled(activePage.toggleKey) ? 'bg-primary' : 'bg-slate-300'"
                  @click="toggleFeature(activePage.toggleKey)"
                >
                  <span
                    class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                    :class="
                      isEffectiveEnabled(activePage.toggleKey)
                        ? 'translate-x-5 rtl:-translate-x-5'
                        : 'translate-x-0'
                    "
                  />
                </button>
              </template>
            </div>
          </div>

          <p
            v-if="activePage.sections.length === 0"
            class="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-600"
          >
            Use the page switch above to show or hide {{ activePage.label }} for all users. Section
            and metric controls for this page will appear here as they are added.
          </p>
        </AppCard>

        <template v-if="activePage.sections.length > 0">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="relative min-w-0 flex-1 sm:max-w-xs">
              <Search
                class="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                v-model="searchQuery"
                type="search"
                aria-label="Filter sections and metrics"
                placeholder="Filter tabs, metrics or cards…"
                class="input-base py-2 ps-9 text-sm"
              />
            </div>

            <div v-if="expandableIds.length > 0 && !hasSearch" class="flex items-center gap-1">
              <AppButton variant="ghost" size="sm" @click="expandAll">Expand all</AppButton>
              <AppButton variant="ghost" size="sm" @click="collapseAll">Collapse all</AppButton>
            </div>
          </div>

          <div
            v-if="visibleSections.length === 0"
            class="card-surface p-6 text-center text-sm text-slate-600"
          >
            No sections or items match “{{ searchQuery }}”.
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="entry in visibleSections"
              :key="entry.section.id"
              class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
              :class="
                entry.section.toggleKey && isParentOff(entry.section.toggleKey) ? 'opacity-65' : ''
              "
            >
              <!-- Section / Tab header row -->
              <div class="flex items-center justify-between gap-3 px-4 py-3.5">
                <button
                  v-if="entry.hasChildren"
                  type="button"
                  :aria-expanded="isSectionExpanded(entry.section.id)"
                  class="focus-visible:ring-primary flex min-w-0 flex-1 items-center gap-3 rounded-lg text-start focus-visible:ring-2 focus-visible:outline-none"
                  @click="toggleSection(entry.section.id)"
                >
                  <ChevronRight
                    class="h-4 w-4 shrink-0 text-slate-500 motion-safe:transition-transform"
                    :class="isSectionExpanded(entry.section.id) ? 'rotate-90' : 'rtl:-scale-x-100'"
                    aria-hidden="true"
                  />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        :id="sectionLabelId(entry.section.id)"
                        class="text-sm font-bold text-slate-900"
                      >
                        {{ entry.section.label }}
                      </span>
                      <AppBadge :variant="entry.section.kind === 'tab' ? 'purple' : 'neutral'">
                        {{ entry.section.kind === 'tab' ? 'Tab' : 'Section' }}
                      </AppBadge>
                      <span class="text-xs font-semibold text-slate-500">
                        {{ sectionCounts(entry.section).enabled }}/{{
                          sectionCounts(entry.section).total
                        }}
                        on
                      </span>
                      <AppBadge
                        v-if="entry.section.toggleKey && isParentOff(entry.section.toggleKey)"
                        variant="neutral"
                      >
                        Hidden by parent
                      </AppBadge>
                    </div>
                    <p v-if="entry.section.description" class="mt-0.5 text-xs text-slate-600">
                      {{ entry.section.description }}
                    </p>
                  </div>
                </button>

                <div v-else class="flex min-w-0 flex-1 items-center gap-3 ps-7">
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        :id="sectionLabelId(entry.section.id)"
                        class="text-sm font-bold text-slate-900"
                      >
                        {{ entry.section.label }}
                      </span>
                      <AppBadge :variant="entry.section.kind === 'tab' ? 'purple' : 'neutral'">
                        {{ entry.section.kind === 'tab' ? 'Tab' : 'Section' }}
                      </AppBadge>
                      <AppBadge
                        v-if="entry.section.toggleKey && isParentOff(entry.section.toggleKey)"
                        variant="neutral"
                      >
                        Hidden by parent
                      </AppBadge>
                    </div>
                    <p v-if="entry.section.description" class="mt-0.5 text-xs text-slate-600">
                      {{ entry.section.description }}
                    </p>
                  </div>
                </div>

                <button
                  v-if="entry.section.toggleKey"
                  type="button"
                  role="switch"
                  :disabled="!canManage || isSaving || isParentOff(entry.section.toggleKey)"
                  :aria-checked="isEffectiveEnabled(entry.section.toggleKey)"
                  :aria-labelledby="sectionLabelId(entry.section.id)"
                  class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  :class="
                    isEffectiveEnabled(entry.section.toggleKey) ? 'bg-primary' : 'bg-slate-300'
                  "
                  @click="toggleFeature(entry.section.toggleKey)"
                >
                  <span
                    class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                    :class="
                      isEffectiveEnabled(entry.section.toggleKey)
                        ? 'translate-x-5 rtl:-translate-x-5'
                        : 'translate-x-0'
                    "
                  />
                </button>
              </div>

              <!-- Tier 3: Expanded section items or sub-tabs -->
              <div
                v-if="entry.hasChildren && isSectionExpanded(entry.section.id)"
                class="space-y-4 border-t border-slate-100 px-4 py-4"
              >
                <!-- Sub-tabbed sections (e.g. CRM › Insights) -->
                <template v-if="entry.subSections.length > 0">
                  <div
                    v-if="!hasSearch"
                    role="tablist"
                    :aria-label="`${entry.section.label} sub-tabs`"
                    class="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3"
                  >
                    <button
                      v-for="subEntry in entry.subSections"
                      :key="subEntry.sub.id"
                      type="button"
                      role="tab"
                      :aria-selected="
                        activeSubTabId(entry.section.id, entry.subSections) === subEntry.sub.id
                      "
                      class="focus-visible:ring-primary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
                      :class="
                        activeSubTabId(entry.section.id, entry.subSections) === subEntry.sub.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      "
                      @click="selectSubTab(entry.section.id, subEntry.sub.id)"
                    >
                      <span
                        class="h-1.5 w-1.5 rounded-full"
                        :class="
                          isEffectiveEnabled(subEntry.sub.toggleKey)
                            ? 'bg-emerald-400'
                            : 'bg-slate-400'
                        "
                        aria-hidden="true"
                      />
                      <span>{{ subEntry.sub.label }}</span>
                    </button>
                  </div>

                  <div
                    v-for="subEntry in hasSearch
                      ? entry.subSections
                      : entry.subSections.filter(
                          (s) => s.sub.id === activeSubTabId(entry.section.id, entry.subSections),
                        )"
                    :key="subEntry.sub.id"
                    class="space-y-3"
                  >
                    <div
                      class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                      :class="isParentOff(subEntry.sub.toggleKey) ? 'opacity-60' : ''"
                    >
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                          <span
                            :id="sectionLabelId(`${entry.section.id}-${subEntry.sub.id}`)"
                            class="text-sm font-bold text-slate-900"
                          >
                            {{ subEntry.sub.label }} sub-tab
                          </span>
                          <AppBadge v-if="isParentOff(subEntry.sub.toggleKey)" variant="neutral">
                            Hidden by parent
                          </AppBadge>
                        </div>
                        <p v-if="subEntry.sub.description" class="mt-0.5 text-xs text-slate-600">
                          {{ subEntry.sub.description }}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        :disabled="!canManage || isSaving || isParentOff(subEntry.sub.toggleKey)"
                        :aria-checked="isEffectiveEnabled(subEntry.sub.toggleKey)"
                        :aria-labelledby="sectionLabelId(`${entry.section.id}-${subEntry.sub.id}`)"
                        class="focus-visible:ring-primary relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        :class="
                          isEffectiveEnabled(subEntry.sub.toggleKey) ? 'bg-primary' : 'bg-slate-300'
                        "
                        @click="toggleFeature(subEntry.sub.toggleKey)"
                      >
                        <span
                          class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                          :class="
                            isEffectiveEnabled(subEntry.sub.toggleKey)
                              ? 'translate-x-5 rtl:-translate-x-5'
                              : 'translate-x-0'
                          "
                        />
                      </button>
                    </div>

                    <div v-if="subEntry.metrics.length > 0" class="space-y-1.5">
                      <p class="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">
                        Metrics
                      </p>
                      <FeatureToggleRow
                        v-for="item in subEntry.metrics"
                        :key="item.key"
                        :item="item"
                        :checked="isEffectiveEnabled(item.key)"
                        :parent-off="isParentOff(item.key)"
                        :disabled="!canManage || isSaving"
                        @toggle="toggleFeature(item.key)"
                      />
                    </div>

                    <div v-if="subEntry.elements.length > 0" class="space-y-1.5">
                      <p class="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">
                        Cards &amp; Elements
                      </p>
                      <FeatureToggleRow
                        v-for="item in subEntry.elements"
                        :key="item.key"
                        :item="item"
                        :checked="isEffectiveEnabled(item.key)"
                        :parent-off="isParentOff(item.key)"
                        :disabled="!canManage || isSaving"
                        @toggle="toggleFeature(item.key)"
                      />
                    </div>
                  </div>
                </template>

                <!-- Standard flat items inside a section, grouped by Metrics vs Cards & Elements -->
                <template v-else>
                  <div v-if="entry.metrics.length > 0" class="space-y-1.5">
                    <p class="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      Metrics
                    </p>
                    <FeatureToggleRow
                      v-for="item in entry.metrics"
                      :key="item.key"
                      :item="item"
                      :checked="isEffectiveEnabled(item.key)"
                      :parent-off="isParentOff(item.key)"
                      :disabled="!canManage || isSaving"
                      @toggle="toggleFeature(item.key)"
                    />
                  </div>

                  <div v-if="entry.elements.length > 0" class="space-y-1.5">
                    <p class="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">
                      Cards &amp; Elements
                    </p>
                    <FeatureToggleRow
                      v-for="item in entry.elements"
                      :key="item.key"
                      :item="item"
                      :checked="isEffectiveEnabled(item.key)"
                      :parent-off="isParentOff(item.key)"
                      :disabled="!canManage || isSaving"
                      @toggle="toggleFeature(item.key)"
                    />
                  </div>
                </template>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ChevronRight, Search } from 'lucide-vue-next';
  import { useId } from 'vue';
  import FeatureToggleRow from '@/components/admin/FeatureToggleRow.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppButton from '@/components/shared/ui/AppButton.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import { useAdminFeatures } from '@/composables/useAdminFeatures';

  defineProps<{ canManage: boolean }>();

  const idPrefix = useId();
  const pageHeadingId = `${idPrefix}-page`;
  const sectionLabelId = (id: string): string => `${idPrefix}-sec-${id}`;

  const {
    pages,
    selectedPageId,
    activePage,
    searchQuery,
    hasSearch,
    visibleSections,
    expandableIds,
    isDirty,
    isSaving,
    pageStatus,
    sectionCounts,
    isParentOff,
    isEffectiveEnabled,
    isSectionExpanded,
    toggleSection,
    expandAll,
    collapseAll,
    activeSubTabId,
    selectSubTab,
    selectPage,
    toggleFeature,
    resetAllOn,
    discard,
    save,
  } = useAdminFeatures();
</script>
