<template>
  <AppModal
    :is-open="isOpen"
    :title="item ? `Edit ${definition.label.toLowerCase()} item` : `Add to ${definition.label}`"
    max-width="max-w-lg"
    :close-on-backdrop="!processing"
    :dirty="dirty"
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

      <AppSelect
        v-if="definition.parent"
        :id="`${formId}-parent`"
        :label="definition.parent.label"
        placeholder="Select…"
        :options="parentSelectOptions"
        :model-value="draft.parentId ?? ''"
        @update:model-value="(v) => (draft.parentId = v || undefined)"
      />

      <AppSelect
        v-if="definition.categories"
        :id="`${formId}-category`"
        label="Category"
        :options="categoryOptions"
        :model-value="draft.category ?? ''"
        @update:model-value="(v) => (draft.category = v)"
      />

      <label v-if="definition.fields.description" :for="`${formId}-desc`" class="block">
        <span class="label-base">Description</span>
        <textarea :id="`${formId}-desc`" v-model="draft.description" rows="2" class="input-base" />
      </label>

      <AppColorPicker v-if="definition.fields.color" v-model="draft.color" />
      <div v-if="definition.fields.icon && definition.fields.shortCode">
        <span class="label-base">Show on cards as</span>
        <AppSegmented
          label="Show on cards as"
          :model-value="chipMode"
          :options="CHIP_MODES"
          @update:model-value="setChipMode"
        />
      </div>
      <label v-if="chipMode === 'text'" :for="`${formId}-short-code`" class="block">
        <span class="label-base">Short code</span>
        <input
          :id="`${formId}-short-code`"
          type="text"
          required
          :maxlength="TAG_SHORT_CODE_MAX"
          placeholder="e.g. EU"
          class="input-base uppercase"
          :value="draft.attrs?.shortCode ?? ''"
          @input="setAttr('shortCode', ($event.target as HTMLInputElement).value.toUpperCase())"
        />
        <span class="muted mt-1 block"
          >Up to {{ TAG_SHORT_CODE_MAX }} letters, shown on cards.</span
        >
      </label>
      <AppIconPicker v-else-if="definition.fields.icon" v-model="draft.icon" />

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
        <AppSelect
          v-else-if="attr.type === 'select'"
          :id="`${formId}-${attr.key}`"
          :label="attr.label"
          :options="attr.options ?? []"
          :model-value="String(attrValue(attr.key) ?? '')"
          @update:model-value="(v) => setAttr(attr.key, v)"
        />
        <label v-else :for="`${formId}-${attr.key}`" class="block">
          <span class="label-base">{{ attr.label }}</span>
          <input
            :id="`${formId}-${attr.key}`"
            :type="attr.type === 'number' ? 'number' : 'text'"
            class="input-base"
            :value="attrValue(attr.key)"
            @input="onTextAttr(attr.key, attr.type, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </template>
    </form>

    <template #footer="{ requestClose }">
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" :disabled="processing" @click="requestClose">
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
  import { computed, ref, toRaw, useId, watch } from 'vue';
  import AppColorPicker from '@/components/shared/ui/AppColorPicker.vue';
  import AppIconPicker from '@/components/shared/ui/AppIconPicker.vue';
  import AppLoader from '@/components/shared/ui/AppLoader.vue';
  import AppModal from '@/components/shared/ui/AppModal.vue';
  import AppSegmented from '@/components/shared/ui/AppSegmented.vue';
  import AppSelect, { type AppSelectOption } from '@/components/shared/ui/AppSelect.vue';
  import type { ConfigAttrValue, ConfigItem, ConfigListDefinition } from '@/types/config';
  import { readAttr } from '@/utils/configItems';
  import { TAG_SHORT_CODE_MAX } from '@/utils/tags';
  import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

  const props = defineProps<{
    isOpen: boolean;
    definition: ConfigListDefinition;
    item: ConfigItem | null;
    parentOptions: ConfigItem[];
    processing: boolean;
    error: string | null;
  }>();

  const emit = defineEmits<{ save: [draft: ConfigItem]; close: [] }>();

  type ChipMode = 'icon' | 'text';
  const CHIP_MODES = [
    { value: 'icon', label: 'Icon' },
    { value: 'text', label: 'Text' },
  ] as const satisfies readonly { value: ChipMode; label: string }[];

  const formId = useId();
  const draft = ref<ConfigItem>({ id: '', name: '', order: 0 });
  const parentSelectOptions = computed<AppSelectOption[]>(() =>
    props.parentOptions.map((parent) => ({
      value: parent.id,
      label: `${parent.name}${parent.archived ? ' (archived)' : ''}`,
    })),
  );
  const categoryOptions = computed<AppSelectOption[]>(
    () => props.definition.categories?.map((c) => ({ value: c.value, label: c.label })) ?? [],
  );

  const blankDraft = (): ConfigItem => ({
    id: '',
    name: '',
    order: 0,
    category: props.definition.categories?.[0]?.value,
    attrs: {},
  });

  const chipMode = ref<ChipMode>('icon');
  const { dirty } = useUnsavedChanges(
    () => props.isOpen,
    () => draft.value,
  );

  watch(
    () => props.isOpen,
    (open) => {
      if (!open) return;
      draft.value = props.item ? structuredClone(toRaw(props.item)) : blankDraft();
      chipMode.value =
        props.definition.fields.shortCode && draft.value.attrs?.shortCode ? 'text' : 'icon';
    },
    { immediate: true },
  );

  /** Switching to Icon drops the short code, so a chip only ever has one way to show. */
  const setChipMode = (mode: ChipMode): void => {
    chipMode.value = mode;
    if (mode === 'icon') {
      const { shortCode: _dropped, ...rest } = draft.value.attrs ?? {};
      draft.value = { ...draft.value, attrs: rest };
    }
  };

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
