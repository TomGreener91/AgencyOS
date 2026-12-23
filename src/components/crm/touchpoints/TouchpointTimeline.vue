<template>
  <div>
    <div v-if="error" class="py-6 text-center text-sm text-slate-600" role="alert">
      {{ error }}
    </div>

    <div
      v-else-if="page.items.length === 0"
      class="py-6 text-center text-sm text-slate-600"
      :aria-busy="loading"
    >
      {{ loading ? 'Loading touchpoints…' : emptyText }}
    </div>

    <div v-else class="space-y-6" :aria-busy="loading">
      <div class="space-y-6 border-s-2 border-slate-200 ps-5">
        <div v-for="eng in page.items" :key="eng.id" class="group relative space-y-2">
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
                <template v-if="showUnit && eng.organisationId">
                  •
                  <RouterLink
                    :to="{
                      name: 'organisation-detail',
                      params: { organisationId: eng.organisationId },
                    }"
                    class="crumb-link"
                  >
                    {{ unitName(eng.organisationId) }}
                  </RouterLink>
                </template>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <div class="flex -space-x-1.5">
                <StaffAvatar
                  v-for="host in eng.internalAttendeeIds"
                  :key="host"
                  class="h-7 w-7 border-2 border-white bg-slate-200 text-slate-700"
                  :name="staffName(host)"
                  :photo-url="staffPhoto(host)"
                  :label="staffName(host)"
                />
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
          <p
            class="max-w-prose rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700"
          >
            {{ eng.notes }}
          </p>
          <TouchpointActionsSummary :actions="actionsOf(eng.id)" />
          <p v-if="peopleFor(eng).length" class="text-xs font-medium text-slate-600">
            With:
            <template v-for="(person, i) in peopleFor(eng)" :key="person.id">
              <RouterLink
                v-if="person.id"
                :to="{ name: 'crm-person', params: { personId: person.id } }"
                class="crumb-link"
                >{{ person.name }}</RouterLink
              >
              <span v-else>{{ person.name }}</span>
              <span v-if="i < peopleFor(eng).length - 1">, </span>
            </template>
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

      <AppPagination
        v-if="page.hasPrev || page.hasNext"
        class="border-t border-slate-100 pt-4"
        :cursor="page"
        label="Touchpoint pages"
        noun="touchpoints"
        @prev="prev"
        @next="next"
      />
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
  import { Edit2, Trash2 } from 'lucide-vue-next';
  import { storeToRefs } from 'pinia';
  import { computed, ref, toRef } from 'vue';
  import { RouterLink } from 'vue-router';
  import TouchpointActionsSummary from '@/components/crm/actions/TouchpointActionsSummary.vue';
  import AppConfirmModal from '@/components/shared/ui/AppConfirmModal.vue';
  import AppPagination from '@/components/shared/ui/AppPagination.vue';
  import StaffAvatar from '@/components/shared/ui/StaffAvatar.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { DETAIL_PAGE_SIZE } from '@/composables/usePagination';
  import { usePersonLabels } from '@/composables/usePersonLabels';
  import { useTimeline } from '@/composables/useTimeline';
  import { useTouchpointActions } from '@/composables/useTouchpointActions';
  import { getIcon } from '@/constants/icons';
  import type { TimelineSubject } from '@/services/crmActivity.service';
  import { useConfigListsStore } from '@/stores/configLists.store';
  import { useCrmStore } from '@/stores/crm.store';
  import { useTouchpointLogStore } from '@/stores/touchpointLog.store';
  import type { ConfigItem, Touchpoint } from '@/types';
  import { formatDate } from '@/utils/format';

  const props = withDefaults(
    defineProps<{
      /** Whose touchpoints to page through, from direct queries. */
      subject: TimelineSubject;
      showUnit?: boolean;
      editable?: boolean;
      pageSize?: number;
      emptyText?: string;
    }>(),
    {
      showUnit: false,
      editable: false,
      pageSize: DETAIL_PAGE_SIZE.touchpoints,
      emptyText: 'No touchpoints logged yet.',
    },
  );

  const crmStore = useCrmStore();
  const configLists = useConfigListsStore();
  const touchpointLog = useTouchpointLogStore();
  const { personLookup, orgIndex } = storeToRefs(crmStore);
  const { staffName, staffPhoto } = usePersonLabels();
  const deleteTarget = ref<Touchpoint | null>(null);
  const { page, loading, error, next, prev } = useTimeline(toRef(props, 'subject'), {
    pageSize: props.pageSize,
  });
  const { actionsOf } = useTouchpointActions(computed(() => page.value.items.map((e) => e.id)));

  const typeOf = (typeId?: string): ConfigItem | undefined =>
    typeId ? configLists.lookup('touchpointTypes').get(typeId) : undefined;
  const typeClasses = (typeId?: string): string[] => {
    const styles = UI_COLOR_MAP[typeOf(typeId)?.color ?? 'gray'];
    return [styles.bg, styles.text];
  };
  const unitName = (id: string): string => orgIndex.value.byId.get(id)?.name ?? 'Unknown';
  const personName = (id: string): string => personLookup.value.get(id)?.fullName ?? 'Someone';
  const peopleFor = (eng: Touchpoint): Array<{ id?: string; name: string }> => [
    ...(eng.personIds ?? []).map((id) => ({ id, name: personName(id) })),
    ...eng.externalAttendeeNames.map((name) => ({ name })),
  ];

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget.value) return;
    await crmStore.deleteTouchpoint(deleteTarget.value.id);
    deleteTarget.value = null;
  };
</script>
