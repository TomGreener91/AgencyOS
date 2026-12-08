import type { InjectionKey } from 'vue';

/** How selects inside a container display: one-line summaries and a clear button, as filter panels want. */
export type SelectDisplay = { compact: boolean; clearable: boolean };

export const SELECT_DISPLAY_KEY: InjectionKey<SelectDisplay> = Symbol('select-display');
