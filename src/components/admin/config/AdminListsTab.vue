<template>
  <div class="grid gap-4 lg:grid-cols-[16rem_1fr]">
    <nav aria-label="Configuration lists" class="card-surface p-2">
      <div v-for="area in AREAS" :key="area" class="mb-2 last:mb-0">
        <p class="px-3 pt-2 pb-1 text-xs font-bold tracking-wider text-slate-500 uppercase">
          {{ area }}
        </p>
        <button
          v-for="def in listsInArea(area)"
          :key="def.key"
          type="button"
          class="focus-visible:ring-primary w-full rounded-lg px-3 py-2 text-start text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            selectedKey === def.key
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100'
          "
          :aria-current="selectedKey === def.key ? 'page' : undefined"
          @click="selectedKey = def.key"
        >
          {{ def.label }}
        </button>
      </div>
    </nav>

    <section class="space-y-4" :aria-labelledby="headingId">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 :id="headingId">{{ definition.label }}</h3>
          <p v-if="definition.description" class="muted mt-1">{{ definition.description }}</p>
        </div>
        <button v-if="canManage" type="button" class="btn-primary" @click="openModal(null)">
          <Plus class="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>

      <AppCard no-padding class="overflow-hidden">
        <table class="w-full text-start text-sm">
          <thead
            class="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase"
          >
            <tr>
              <th scope="col" class="px-4 py-3 text-start">Name</th>
              <th scope="col" class="hidden px-4 py-3 text-start md:table-cell">Details</th>
              <th scope="col" class="px-4 py-3 text-end">Actions</th>
            </tr>
          </thead>
          <tbody v-for="group in groups" :key="group.id" class="divide-y divide-slate-100">
            <tr v-if="group.label" class="bg-slate-50/60">
              <th
                colspan="3"
                scope="colgroup"
                class="px-4 py-2 text-start text-xs font-bold text-slate-600"
              >
                {{ group.label }}
              </th>
            </tr>
            <tr v-if="group.items.length === 0">
              <td colspan="3" class="p-6 text-center text-sm text-slate-600">Nothing here yet.</td>
            </tr>
            <tr
              v-for="(row, index) in group.items"
              :key="row.id"
              class="group hover:bg-slate-50"
              :class="row.archived ? 'opacity-70' : ''"
            >
              <td class="px-4 py-3">
                <div class="flex items-center gap-2 font-semibold text-slate-900">
                  <span
                    v-if="row.color || row.icon"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    :class="
                      row.color
                        ? [UI_COLOR_MAP[row.color].bg, UI_COLOR_MAP[row.color].text]
                        : 'bg-slate-100 text-slate-600'
                    "
                    aria-hidden="true"
                  >
                    <component
                      :is="getIcon(row.icon)"
                      v-if="row.icon"
                      class="motion-icon-wiggle h-3.5 w-3.5"
                    />
                    <span v-else class="h-2.5 w-2.5 rounded-full bg-current" />
                  </span>
                  <span :class="row.archived ? 'italic' : ''">{{ row.name }}</span>
                  <AppBadge v-if="row.archived" variant="neutral">Archived</AppBadge>
                </div>
              </td>
              <td class="hidden px-4 py-3 md:table-cell">
                <div class="flex flex-wrap gap-1.5">
                  <AppBadge v-for="detail in detailsFor(row)" :key="detail" variant="info">
                    {{ detail }}
                  </AppBadge>
                  <span v-if="row.description" class="text-xs text-slate-600">{{
                    row.description
                  }}</span>
                </div>
              </td>
              <td class="px-4 py-3 text-end">
                <div v-if="canManage" class="flex items-center justify-end gap-1">
                  <template v-if="definition.ordered">
                    <button
                      type="button"
                      class="btn-ghost p-1.5"
                      :aria-label="`Move ${row.name} up`"
                      :disabled="processing || index === 0"
                      @click="move(row.id, -1)"
                    >
                      <ArrowUp class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="btn-ghost p-1.5"
                      :aria-label="`Move ${row.name} down`"
                      :disabled="processing || index === group.items.length - 1"
                      @click="move(row.id, 1)"
                    >
                      <ArrowDown class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </template>
                  <button
                    type="button"
                    class="btn-ghost p-1.5"
                    :aria-label="`Edit ${row.name}`"
                    @click="openModal(row)"
                  >
                    <Edit2 class="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="btn-ghost p-1.5"
                    :aria-label="row.archived ? `Restore ${row.name}` : `Archive ${row.name}`"
                    :disabled="processing"
                    @click="archiveTarget = row"
                  >
                    <ArchiveRestore v-if="row.archived" class="h-4 w-4" aria-hidden="true" />
                    <Archive v-else class="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span v-else class="text-xs text-slate-500">Read-only</span>
              </td>
            </tr>
          </tbody>
        </table>
      </AppCard>
    </section>

    <AdminConfigItemModal
      :is-open="isModalOpen"
      :definition="definition"
      :item="editing"
      :parent-options="parentOptions"
      :processing="processing"
      :error="formError"
      @save="handleSave"
      @close="isModalOpen = false"
    />

    <AppConfirmModal
      :is-open="Boolean(archiveTarget)"
      :title="archiveTarget?.archived ? 'Restore item' : 'Archive item'"
      :message="
        archiveTarget?.archived
          ? `Restore “${archiveTarget?.name}”?`
          : `Archive “${archiveTarget?.name}”? Records that use it keep their reference.`
      "
      :confirm-label="archiveTarget?.archived ? 'Restore' : 'Archive'"
      :variant="archiveTarget?.archived ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="confirmArchive"
      @cancel="archiveTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Edit2, Plus } from 'lucide-vue-next';
  import { onMounted, ref, useId } from 'vue';
  import AdminConfigItemModal from '@/components/admin/config/AdminConfigItemModal.vue';
  import AppBadge from '@/components/shared/ui/AppBadge.vue';
  import AppCard from '@/components/shared/ui/AppCard.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useAdminConfigLists } from '@/composables/useAdminConfigLists';
  import { getIcon } from '@/constants/icons';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import type { ConfigItem } from '@/types/config';

  const props = defineProps<{ showArchived: boolean; canManage: boolean }>();

  const AREAS = ['CRM', 'Shared'] as const;
  const headingId = useId();

  const {
    selectedKey,
    definition,
    processing,
    groups,
    parentOptions,
    listsInArea,
    detailsFor,
    save,
    move,
    toggleArchived,
  } = useAdminConfigLists(() => props.showArchived);

  const isModalOpen = ref(false);
  const editing = ref<ConfigItem | null>(null);
  const formError = ref<string | null>(null);
  const archiveTarget = ref<ConfigItem | null>(null);

  onMounted(() => {
    void useConfigListsStore().ensureLoaded();
  });

  const openModal = (item: ConfigItem | null): void => {
    if (!props.canManage) return;
    editing.value = item;
    formError.value = null;
    isModalOpen.value = true;
  };

  const handleSave = async (draft: ConfigItem): Promise<void> => {
    const result = await save(draft);
    if (result.ok) isModalOpen.value = false;
    else formError.value = result.error ?? 'Unable to save.';
  };

  const confirmArchive = async (): Promise<void> => {
    if (!archiveTarget.value) return;
    await toggleArchived(archiveTarget.value);
    archiveTarget.value = null;
  };
</script>
