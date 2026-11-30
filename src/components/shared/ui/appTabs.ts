import type { Component } from 'vue';

/** One tab in an `AppTabs` bar; kept in a .ts file so the type resolves cleanly for type-aware linting. */
export interface AppTabOption<T extends string = string> {
  value: T;
  label: string;
  icon?: Component;
  badge?: number;
  badgeVariant?: 'danger' | 'neutral';
}
