<template>
  <fieldset>
    <legend class="label-base">{{ label }}</legend>
    <p v-if="sections.length === 0" class="muted">
      No tags set up yet — add some in Admin › Lists.
    </p>
    <div v-for="section in sections" :key="section.group.id" class="mb-3 last:mb-0">
      <p class="mb-1.5 text-xs font-semibold text-slate-600">
        {{ section.group.name }}
        <span class="font-normal text-slate-500"
          >· {{ section.single ? 'pick one' : 'pick any' }}</span
        >
      </p>
      <div
        class="flex flex-wrap gap-1.5"
        :role="section.single ? 'radiogroup' : 'group'"
        :aria-label="section.group.name"
      >
        <button
          v-for="tag in section.tags"
          :key="tag.id"
          type="button"
          :role="section.single ? 'radio' : 'checkbox'"
          :aria-checked="modelValue.includes(tag.id)"
          class="tag-chip group focus-visible:ring-primary border transition-colors focus-visible:ring-2 focus-visible:outline-none"
          :class="
            modelValue.includes(tag.id)
              ? [
                  UI_COLOR_MAP[tag.color ?? 'gray'].bg,
                  UI_COLOR_MAP[tag.color ?? 'gray'].text,
                  'border-current',
                ]
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          "
          @click="emit('update:modelValue', toggleTag(modelValue, tag.id, tagContext))"
        >
          <component
            :is="getIcon(tag.icon)"
            class="motion-icon-pop h-3.5 w-3.5"
            aria-hidden="true"
          />
          <span>{{ tag.name }}</span>
        </button>
      </div>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import { UI_COLOR_MAP } from '@/components/shared/ui/uiColors';
  import { CONFIG_LISTS } from '@/config/configLists';
  import { useTagContext } from '@/composables/useTagContext';
  import { getIcon } from '@/constants/icons';
  import type { ConfigItem, TaggableEntity } from '@/types/config';
  import { readAttr } from '@/utils/configItems';
  import { tagsApplicableTo, toggleTag } from '@/utils/tags';

  const props = withDefaults(
    defineProps<{ entity: TaggableEntity; modelValue: string[]; label?: string }>(),
    { label: 'Tags' },
  );

  const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>();

  const tagContext = useTagContext();

  const sections = computed(() => {
    const current = tagContext.value;
    const byGroup = new Map<string, ConfigItem[]>();
    for (const tag of tagsApplicableTo(props.entity, current, props.modelValue)) {
      const key = tag.parentId ?? '';
      byGroup.set(key, [...(byGroup.get(key) ?? []), tag]);
    }
    return [...byGroup.entries()].flatMap(([groupId, tags]) => {
      const group = current.groups.get(groupId);
      if (!group) return [];
      const single = readAttr<string>(group, CONFIG_LISTS.tagGroups, 'selection') === 'single';
      return [{ group, tags, single }];
    });
  });
</script>
