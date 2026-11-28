<template>
  <div>
    <div v-if="engagements.length === 0" class="py-6 text-center text-sm text-slate-600">
      {{ emptyText }}
    </div>

    <div v-else class="space-y-6">
      <div class="space-y-6 border-s-2 border-slate-200 ps-5">
        <div v-for="eng in paged" :key="eng.id" class="group relative space-y-2">
          <div
            class="absolute -start-[33px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white shadow-sm"
            :class="typeClasses(eng.typeId)"
            aria-hidden="true"
          >
            <component
              :is="getIcon(typeOf(eng.typeId)?.icon ?? 'message-square')"
              class="motion-icon-pop h-3 w-3"
            />
          </div>
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-slate-900">
                <button
                  type="button"
                  class="crumb-link text-start"
                  @click="touchpointLog.openView(eng.id)"
                >
                  {{ eng.subject }}
                </button>
              </h3>
              <p class="text-xs font-medium text-slate-600">
                {{ formatDate(eng.date) }} • {{ typeOf(eng.typeId)?.name ?? 'Touchpoint' }}
                <template v-if="showUnit && eng.clientId">
                  •
                  <RouterLink
                    :to="{ name: 'client-detail', params: { clientId: eng.clientId } }"
                    class="crumb-link"
                  >
                    {{ unitName(eng.clientId) }}
                  </RouterLink>
                </template>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <div class="flex -space-x-1.5">
                <span
                  v-for="host in eng.internalAttendeeIds"
                  :key="host"
                  :title="staffName(host)"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-slate-700"
                >
                  {{ (staffName(host) ?? '?').slice(0, 1).toUpperCase() }}
                </span>
              </div>
              <template v-if="editable">
                <button
                  type="button"
                  class="btn-ghost p-1.5"
                  :aria-label="`Edit ${eng.subject}`"
                  @click="touchpointLog.openEdit(eng.id)"
                >
                  <Edit2 class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="btn-ghost p-1.5"
                  :aria-label="`Delete ${eng.subject}`"
                  @click="deleteTarget = eng"
                >
                  <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </template>
            </div>
          </div>
          <p class="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">
            {{ eng.notes }}
          </p>
          <NextStepItem
            v-if="eng.nextStep"
            :step="eng.nextStep"
            :target="{ kind: 'touchpoint', id: eng.id }"
            :can-complete="editable"
          />
          <p v-if="peopleFor(eng).length" class="text-xs font-medium text-slate-600">
            With:
            <template v-for="(person, i) in peopleFor(eng)" :key="person.id">
              <RouterLink
                v-if="person.id"
                :to="{ name: 'crm-person', params: { stakeholderId: person.id } }"
                class="crumb-link"
                >{{ person.name }}</RouterLink
              >
              <span v-else>{{ person.name }}</span>
              <span v-if="i < peopleFor(eng).length - 1">, </span>
            </template>
          </p>
          <p
            v-for="change in eng.levelChanges ?? []"
            :key="change.stakeholderId"
            class="text-xs text-emerald-700"
          >
            Relationship with {{ personName(change.stakeholderId) }} now
            <strong>{{ levelName(change.to) }}</strong>
          </p>
          <ul v-if="eng.links?.length" class="flex flex-wrap gap-2">
            <li v-for="link in eng.links" :key="link.id">
              <a
                :href="link.url"
                target="_blank"
                rel="noopener noreferrer"
                class="text-primary text-xs hover:underline"
              >
                {{ link.label || link.url }}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div
        v-if="totalPages > 1"
        class="flex items-center justify-between border-t border-slate-100 pt-4"
      >
        <button
          type="button"
          :disabled="page <= 1"
          class="btn-secondary px-3 py-1.5 text-xs"
          @click="page -= 1"
        >
          <ChevronLeft class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          <span>Previous</span>
        </button>
        <span class="text-xs font-semibold text-slate-600"
          >Page {{ page }} of {{ totalPages }}</span
        >
        <button
          type="button"
          :disabled="page >= totalPages"
          class="btn-secondary px-3 py-1.5 text-xs"
          @click="page += 1"
        >
          <span>Next</span>
          <ChevronRight class="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        </button>
      </div>
    </div>

    <AppConfirmModal
      :is-open="Boolean(deleteTarget)"
      title="Delete touchpoint"
      :message="`Delete “${deleteTarget?.subject}”? People's last-touched dates are recalculated.`"
      confirm-label="Delete"
      variant="danger"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
  import { ChevronLeft, ChevronRight, Edit2, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, watch } from 'vue';
  import { RouterLink } from 'vue-router';
  import NextStepItem from '@/components/crm/touchpoints/NextStepItem.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useStakeholderLabels } from '@/composables/useStakeholderLabels';
  import { getIcon } from '@/constants/icons';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ConfigItem, Engagement } from '@/types';
  import { formatDate } from '@/utils/format';
  import { levelLabel } from '@/utils/levels';

  const props = withDefaults(
    defineProps<{
      engagements: Engagement[];
      showUnit?: boolean;
      editable?: boolean;
      pageSize?: number;
      emptyText?: string;
    }>(),
    { showUnit: false, editable: false, pageSize: 5, emptyText: 'No touchpoints logged yet.' },
  );

  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const touchpointLog = useTouchpointLogStore();
  const { stakeholderLookup, orgIndex } = storeToRefs(crmStore);
  const { staffName } = useStakeholderLabels();
  const page = ref(1);
  const deleteTarget = ref<Engagement | null>(null);

  watch(
    () => props.engagements.length,
    () => {
      page.value = Math.min(page.value, Math.max(1, totalPages.value));
    },
  );

  const totalPages = computed(() =>
    Math.max(1, Math.ceil(props.engagements.length / props.pageSize)),
  );
  const paged = computed(() =>
    props.engagements.slice((page.value - 1) * props.pageSize, page.value * props.pageSize),
  );

  const typeOf = (typeId?: string): ConfigItem | undefined =>
    typeId ? configLists.lookup('touchpointTypes').get(typeId) : undefined;
  const typeClasses = (typeId?: string): string[] => {
    const styles = UI_COLOR_MAP[typeOf(typeId)?.color ?? 'gray'];
    return [styles.bg, styles.text];
  };
  const unitName = (id: string): string => orgIndex.value.byId.get(id)?.name ?? 'Unknown';
  const personName = (id: string): string => stakeholderLookup.value.get(id)?.fullName ?? 'Someone';
  const levelName = (level: number): string =>
    levelLabel(level, configLists.items('relationshipLevels', { includeArchived: true }));
  const peopleFor = (eng: Engagement): Array<{ id?: string; name: string }> => [
    ...(eng.stakeholderIds ?? []).map((id) => ({ id, name: personName(id) })),
    ...eng.externalAttendeeNames.map((name) => ({ name })),
  ];

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget.value) return;
    await crmStore.deleteTouchpoint(deleteTarget.value.id);
    deleteTarget.value = null;
  };
</script>
