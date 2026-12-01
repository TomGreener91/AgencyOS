/** Maximum options a searchable picker renders at once. */
export const PICKER_RENDER_LIMIT = 50;

/** Caps a filtered option list so large pickers never render thousands of rows. */
export function limitOptions<T>(
  options: readonly T[],
  limit = PICKER_RENDER_LIMIT,
): { shown: T[]; hidden: number } {
  const shown = options.slice(0, limit);
  return { shown, hidden: options.length - shown.length };
}
