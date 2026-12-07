<template>
  <AppModal
    :is-open="Boolean(touchpoint)"
    :title="touchpoint?.subject ?? 'Touchpoint'"
    max-width="max-w-2xl"
    @close="close()"
  >
    <div v-if="touchpoint" class="space-y-5">
      <div class="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span class="tag-chip" :class="typeClasses">
          <component
            :is="getIcon(type?.icon ?? 'message-square')"
            class="h-3.5 w-3.5"
            aria-hidden="true"
          />
          {{ type?.name ?? 'Touchpoint' }}
        </span>
        <span>{{ formatDate(touchpoint.date) }}</span>
        <AppTagIcons :tag-ids="touchpoint.tagIds ?? []" />
        <template v-if="touchpoint.organisationId">
          <span aria-hidden="true">•</span>
          <RouterLink
            :to="{
              name: 'organisation-detail',
              params: { organisationId: touchpoint.organisationId },
            }"
            class="crumb-link"
            @click="close()"
          >
            {{ unitPath }}
          </RouterLink>
        </template>
      </div>

      <section>
        <h3 class="label-base">Notes</h3>
        <p class="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">
          {{ touchpoint.notes || 'No notes.' }}
        </p>
      </section>

      <dl class="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt class="label-base">With</dt>
          <dd v-if="people.length" class="text-slate-800">
            <template v-for="(person, i) in people" :key="`${person.id ?? ''}-${person.name}`">
              <RouterLink
                v-if="person.id"
                :to="{ name: 'crm-person', params: { personId: person.id } }"
                class="crumb-link"
                @click="close()"
                >{{ person.name }}</RouterLink
              >
              <span v-else>{{ person.name }}</span>
              <span v-if="i < people.length - 1">, </span>
            </template>
          </dd>
          <dd v-else class="text-slate-500 italic">Nobody recorded</dd>
        </div>
        <div>
          <dt class="label-base">Our team</dt>
          <dd class="text-slate-800">{{ team.join(', ') || '—' }}</dd>
        </div>
        <div v-for="group in projectGroups" :key="group.label">
          <dt class="label-base">{{ group.label }}</dt>
          <dd class="flex flex-wrap gap-x-2">
            <RouterLink
              v-for="o in group.projects"
              :key="o.id"
              :to="{ name: 'project-detail', params: { projectId: o.id } }"
              class="crumb-link"
              @click="close()"
              >{{ o.name }}</RouterLink
            >
          </dd>
        </div>
        <CustomFieldList entity="touchpoint" :values="touchpoint.fields" />
        <div v-if="touchpoint.createdBy">
          <dt class="label-base">Logged by</dt>
          <dd class="text-slate-800">{{ staffName(touchpoint.createdBy) ?? 'Unknown' }}</dd>
        </div>
      </dl>

      <section v-if="actionsOf(touchpoint.id).length">
        <h3 class="label-base">Actions</h3>
        <ActionDetailList :actions="actionsOf(touchpoint.id)" :can-complete="canEdit" />
      </section>
      <ul v-if="touchpoint.links?.length" class="flex flex-wrap gap-3">
        <li v-for="link in touchpoint.links" :key="link.id">
          <a
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
            class="text-primary text-sm hover:underline"
            >{{ link.label || link.url }}</a
          >
        </li>
      </ul>

      <form v-if="canEdit" class="space-y-2" @submit.prevent="addUpdate">
        <label :for="`${id}-update`" class="block">
          <span class="label-base">Add an update</span>
          <textarea
            :id="`${id}-update`"
            v-model="update"
            rows="3"
            class="input-base"
            placeholder="What has happened since? It is added to the notes with today's date and your name."
          />
        </label>
        <div class="flex justify-end">
          <button type="submit" class="btn-secondary group" :disabled="saving || !update.trim()">
            <MessageSquarePlus class="motion-icon-pop h-4 w-4" aria-hidden="true" />
            <span>Add update</span>
          </button>
        </div>
      </form>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" @click="close()">Close</button>
        <button v-if="canEdit" type="button" class="btn-primary" @click="edit()">
          <Edit2 class="h-4 w-4" aria-hidden="true" />
          <span>Edit</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { Edit2, MessageSquarePlus } from 'lucide-vue-next';
  import { computed, useId } from 'vue';
  import { RouterLink } from 'vue-router';
  import CustomFieldList from '@/components/crm/fields/CustomFieldList.vue';
  import ActionDetailList from '@/components/crm/actions/ActionDetailList.vue';
  import AppTagIcons from '@/components/shared/tags/AppTagIcons.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { useTouchpointActions } from '@/composables/useTouchpointActions';
  import { useTouchpointView } from '@/composables/useTouchpointView';
  import { getIcon } from '@/constants/icons';
  import { formatDate } from '@/utils/format';

  const id = useId();
  const {
    touchpoint,
    type,
    unitPath,
    people,
    team,
    projects,
    shownProjects,
    canEdit,
    update,
    saving,
    staffName,
    addUpdate,
    edit,
    close,
  } = useTouchpointView();
  const { actionsOf } = useTouchpointActions(
    computed(() => (touchpoint.value ? [touchpoint.value.id] : [])),
  );

  const projectGroups = computed(() =>
    [
      { label: 'Projects discussed', projects: projects.value },
      { label: 'Projects shown', projects: shownProjects.value },
    ].filter((group) => group.projects.length),
  );

  const typeClasses = computed(() => {
    const styles = UI_COLOR_MAP[type.value?.color ?? 'gray'];
    return [styles.bg, styles.text];
  });
</script>
