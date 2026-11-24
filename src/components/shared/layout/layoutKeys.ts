import type { InjectionKey, Ref } from 'vue';

export const IS_SCROLLED_KEY: InjectionKey<Ref<boolean>> = Symbol('mainIsScrolled');
