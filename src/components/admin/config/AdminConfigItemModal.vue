<template>
  <AppModal
    :is-open="isOpen"
    :title="item ? `Edit ${definition.label.toLowerCase()} item` : `Add to ${definition.label}`"
    max-width="max-w-lg"
    :close-on-backdrop="!processing"
    @close="emit('close')"
  >
    <form :id="formId" class="space-y-4" @submit.prevent="emit('save', draft)">
      <div
        v-if="error"
        role="alert"
        class="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
      >
        {{ error }}
      </div>

      <label :for="`${formId}-name`" class="block">
        <span class="label-base">Name</span>
        <input
          :id="`${formId}-name`"
          v-model="draft.name"
          type="text"
          required
          :maxlength="definition.nameMaxLength"
          class="input-base"
        />
        <span v-if="definition.nameMaxLength" class="muted mt-1 block">
          {{ draft.name.length }} / {{ definition.nameMaxLength }} characters
        </span>
      </label>

      <label v-if="definition.parent" :for="`${formId}-parent`" class="block">
        <span class="label-base">{{ definition.parent.label }}</span>
        <select :id="`${formId}-parent`" v-model="draft.parentId" class="input-base">
          <option :value="undefined" disabled>Select…</option>
          <option v-for="parent in parentOptions" :key="parent.id" :value="parent.id">
            {{ parent.name }}{{ parent.archived ? ' (archived)' : '' }}
          </option>
        </select>
      </label>

      <label v-if="definition.categories" :for="`${formId}-category`" class="block">
        <span class="label-base">Category</span>
        <select :id="`${formId}-category`" v-model="draft.category" class="input-base">
          <option v-for="cat in definition.categories" :key="cat.value" :value="cat.value">
            {{ cat.label }}
          </option>
        </select>
      </label>

      <label v-if="definition.fields.description" :for="`${formId}-desc`" class="block">
        <span class="label-base">Description</span>
        <textarea :id="`${formId}-desc`" v-model="draft.description" rows="2" class="input-base" />
      </label>

      <AppColorPicker v-if="definition.fields.color" v-model="draft.color" />
      <AppIconPicker v-if="definition.fields.icon" v-model="draft.icon" />

      <template v-for="attr in definition.attrs" :key="attr.key">
        <label
          v-if="attr.type === 'boolean'"
          :for="`${formId}-${attr.key}`"
          class="flex items-center gap-3 text-sm font-medium text-slate-700"
        >
          <input
            :id="`${formId}-${attr.key}`"
            type="checkbox"
            class="h-4 w-4 rounded border-slate-300"
            :checked="Boolean(attrValue(attr.key))"
            @change="setAttr(attr.key, ($event.target as HTMLInputElement).checked)"
          />
          {{ attr.label }}
        </label>
        <fieldset v-else-if="attr.type === 'multiselect'">
          <legend class="label-base">{{ attr.label }}</legend>
          <div class="flex flex-wrap gap-3">
            <label
              v-for="opt in attr.options"
              :key="opt.value"
              :for="`${formId}-${attr.key}-${opt.value}`"
              class="flex items-center gap-2 text-sm text-slate-700"
            >
              <input
                :id="`${formId}-${attr.key}-${opt.value}`"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-300"
                :checked="multiValue(attr.key).includes(opt.value)"
                @change="toggleMulti(attr.key, opt.value)"
              />
              {{ opt.label }}
            </label>
          </div>
        </fieldset>
        <label v-else :for="`${formId}-${attr.key}`" class="block">
          <span class="label-base">{{ attr.label }}</span>
          <select
            v-if="attr.type === 'select'"
            :id="`${formId}-${attr.key}`"
            class="input-base"
            :value="attrValue(attr.key)"
            @change="setAttr(attr.key, ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="opt in attr.options" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <input
            v-else
            :id="`${formId}-${attr.key}`"
            :type="attr.type === 'number' ? 'number' : 'text'"
            class="input-base"
            :value="attrValue(attr.key)"
            @input="onTextAttr(attr.key, attr.type, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </template>
    </form>

    <template #footer>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="emit('close')">
          Cancel
        </button>
        <button :form="formId" type="submit" class="btn-primary" :disabled="processing">
          <AppLoader v-if="processing" :size="16" label="Saving" color-class="text-white" />
          <span>{{ item ? 'Save changes' : 'Add' }}</span>
        </button>
      </div>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
  import { ref, toRaw, useId, watch } from 'vue';
  import AppColorPicker from '@/components/shared/ui/AppColorPicker.vue';
  import AppIconPicker from '@/components/shared/ui/AppIconPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import type { ConfigAttrValue, ConfigItem, ConfigListDefinition } from '@/types/config';
  import { readAttr } from '@/utils/configItems';

  const props = defineProps<{
    isOpen: boolean;
    definition: ConfigListDefinition;
    item: ConfigItem | null;
    parentOptions: ConfigItem[];
    processing: boolean;
    error: string | null;
  }>();

  const emit = defineEmits<{ save: [draft: ConfigItem]; close: [] }>();

  const formId = useId();
  const draft = ref<ConfigItem>({ id: '', name: '', order: 0 });

  const blankDraft = (): ConfigItem => ({
    id: '',
    name: '',
    order: 0,
    category: props.definition.categories?.[0]?.value,
    attrs: {},
  });

  watch(
    () => props.isOpen,
    (open) => {
      if (open) draft.value = props.item ? structuredClone(toRaw(props.item)) : blankDraft();
    },
    { immediate: true },
  );

  const attrValue = (key: string): ConfigAttrValue | undefined =>
    readAttr<ConfigAttrValue | undefined>(draft.value, props.definition, key);

  const multiValue = (key: string): string[] => {
    const value = attrValue(key);
    return Array.isArray(value) ? value : [];
  };

  const setAttr = (key: string, value: ConfigAttrValue): void => {
    draft.value = { ...draft.value, attrs: { ...draft.value.attrs, [key]: value } };
  };

  const toggleMulti = (key: string, option: string): void => {
    const current = multiValue(key);
    setAttr(
      key,
      current.includes(option) ? current.filter((v) => v !== option) : [...current, option],
    );
  };

  const onTextAttr = (key: string, type: string, raw: string): void =>
    setAttr(key, type === 'number' ? Number(raw) : raw);
</script>
