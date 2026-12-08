/** One choice in `AppSelect`, `AppSearchableSelect` or `AppSelectBase`; kept in a .ts file so type-aware lint can resolve it. */
export interface AppSelectOption {
  value: string;
  label: string;
  subLabel?: string;
  group?: string;
  icon?: string;
  disabled?: boolean;
}
