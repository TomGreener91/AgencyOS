import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useConfigListsStore } from '@/stores/configLists.store';
import type { CustomFieldDefinition } from '@/types/config';

const { getCustomFields, getConfigList } = vi.hoisted(() => ({
  getCustomFields: vi.fn<() => Promise<CustomFieldDefinition[]>>(),
  getConfigList: vi.fn<(key: string) => Promise<[]>>(),
}));

vi.mock('@/services/data.service', () => ({ dataService: { getCustomFields, getConfigList } }));

const market: CustomFieldDefinition = {
  id: 'market',
  name: 'Market',
  kind: 'single',
  appliesTo: ['stakeholder'],
  order: 1,
  options: [{ id: 'uk', name: 'United Kingdom', order: 1 }],
};

describe('configLists store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    getCustomFields.mockReset().mockResolvedValue([market]);
    getConfigList.mockReset().mockResolvedValue([]);
  });

  it('loads custom field options from their field, without reading a list for them', async () => {
    const store = useConfigListsStore();
    await store.refresh();

    expect(store.items('cf_market').map((o) => o.name)).toEqual(['United Kingdom']);
    expect(getConfigList.mock.calls.map(([key]) => key)).not.toContain('cf_market');
  });

  it('reloads the fields, not a list, when one field’s options change', async () => {
    const store = useConfigListsStore();
    await store.refresh();
    getConfigList.mockClear();
    getCustomFields.mockResolvedValue([
      { ...market, options: [...(market.options ?? []), { id: 'ie', name: 'Ireland', order: 2 }] },
    ]);

    await store.refresh('cf_market');

    expect(store.items('cf_market').map((o) => o.id)).toEqual(['uk', 'ie']);
    expect(getConfigList).not.toHaveBeenCalled();
  });
});
