import type { RouteLocationRaw } from 'vue-router';

/** One labelled bar in a horizontal bar list. */
export type BarItem = {
  id: string;
  label: string;
  value: number;
  note?: string;
  to?: RouteLocationRaw;
};
