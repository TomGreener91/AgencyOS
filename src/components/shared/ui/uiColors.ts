export type UiColor =
  'blue' | 'green' | 'red' | 'amber' | 'purple' | 'gray' | 'indigo' | 'cyan' | 'emerald';

export interface UiColorStyles {
  borderStart: string;
  bg: string;
  text: string;
}

export const UI_COLOR_MAP: Record<UiColor, UiColorStyles> = {
  blue: { borderStart: 'border-s-blue-500', bg: 'bg-blue-50', text: 'text-blue-700' },
  green: { borderStart: 'border-s-green-500', bg: 'bg-green-50', text: 'text-green-700' },
  red: { borderStart: 'border-s-red-500', bg: 'bg-red-50', text: 'text-red-700' },
  amber: { borderStart: 'border-s-amber-500', bg: 'bg-amber-50', text: 'text-amber-700' },
  purple: { borderStart: 'border-s-purple-500', bg: 'bg-purple-50', text: 'text-purple-700' },
  gray: { borderStart: 'border-s-slate-500', bg: 'bg-slate-100', text: 'text-slate-700' },
  indigo: { borderStart: 'border-s-indigo-500', bg: 'bg-indigo-50', text: 'text-indigo-700' },
  cyan: { borderStart: 'border-s-cyan-500', bg: 'bg-cyan-50', text: 'text-cyan-700' },
  emerald: { borderStart: 'border-s-emerald-500', bg: 'bg-emerald-50', text: 'text-emerald-700' },
};

/** Solid (500-step) fills for chart marks such as map dots; text never uses these. */
export const UI_COLOR_HEX: Record<UiColor, string> = {
  blue: '#3b82f6',
  green: '#22c55e',
  red: '#ef4444',
  amber: '#f59e0b',
  purple: '#a855f7',
  gray: '#64748b',
  indigo: '#6366f1',
  cyan: '#06b6d4',
  emerald: '#10b981',
};
