<template>
  <div>
    <AppSearchableSelect
      v-if="options.length"
      :label="label"
      :options="options"
      :model-value="modelValue"
      placeholder="Add tags…"
      @update:model-value="update"
    />
    <template v-else>
      <span class="label-base">{{ label }}</span>
      <p class="muted">No tags set up yet — add some in Admin › Fields › Tags.</p>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';
  import AppSearchableSelect from '@/components/shared/ui/AppSearchableSelect.vue';
  import { CONFIG_LISTS } from '@/config/configLists';
  import { useTagContext } from '@/composables/useTagContext';
  import type { ConfigItem, SelectOption, TaggableEntity } from '@/types';
  import { readAttr } from '@/utils/configItems';
  import { tagsApplicableTo, toggleTag } from '@/utils/tags';

  const props = withDefaults(
    defineProps<{ entity: TaggableEntity; modelValue: string[]; label?: string }>(),
    { label: 'Tags' },
  );

  const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>();

  const tagContext = useTagContext();

  /** Every applicable tag in one searchable list, grouped under its tag group's name. */
  const options = computed<SelectOption[]>(() => {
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
      const heading = `${group.name} · ${single ? 'pick one' : 'pick any'}`;
      return tags.map((tag) => ({
        id: tag.id,
        label: tag.archived ? `${tag.name} (archived)` : tag.name,
        subLabel: tag.description,
        icon: tag.icon,
        group: heading,
      }));
    });
  });

  /** Applies the change tag by tag, so choosing in a pick-one group replaces that group's tag. */
  const update = (values: string[]): void => {
    const removed = props.modelValue.filter((id) => !values.includes(id));
    const added = values.filter((id) => !props.modelValue.includes(id));
    let next = props.modelValue.filter((id) => !removed.includes(id));
    for (const id of added) next = toggleTag(next, id, tagContext.value);
    emit('update:modelValue', next);
  };
</script>
