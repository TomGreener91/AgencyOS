import { describe, expect, it } from 'vitest';
import { withoutServerFields } from '@/services/crmWriteOps';

describe('withoutServerFields', () => {
  it('drops the derived project fields and the old sync stamp, keeping the rest', () =>
    expect(
      withoutServerFields({
        id: 'p',
        name: 'X',
        influenced: true,
        approvedRevenue: 5,
        syncAt: 1,
      }),
    ).toEqual({ id: 'p', name: 'X' }));
});
