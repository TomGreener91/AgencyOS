import { describe, expect, it } from 'vitest';
import { PICKER_RENDER_LIMIT, limitOptions } from './selectOptions';

const makeOptions = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

describe('limitOptions', () => {
  it('caps at the default limit and reports the hidden remainder', () => {
    const { shown, hidden } = limitOptions(makeOptions(120));
    expect(PICKER_RENDER_LIMIT).toBe(50);
    expect(shown).toHaveLength(50);
    expect(hidden).toBe(70);
  });

  it('shows everything when under the limit', () => {
    const { shown, hidden } = limitOptions(makeOptions(10));
    expect(shown).toHaveLength(10);
    expect(hidden).toBe(0);
  });

  it('keeps the first options in order and honors a custom limit', () => {
    const { shown, hidden } = limitOptions(makeOptions(5), 2);
    expect(shown).toEqual([0, 1]);
    expect(hidden).toBe(3);
  });
});
