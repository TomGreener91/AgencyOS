import { describe, expect, it } from 'vitest';
import type { StaffRole } from '@/types';
import { rolesInForceOn } from '@/utils/roles';

const role = (id: string, over: Partial<StaffRole> = {}): StaffRole => ({
  id,
  roleName: 'Designer',
  band: 'Mid',
  hourlyRate: 50,
  effectiveDate: '2025-01-01',
  ...over,
});

describe('rolesInForceOn', () => {
  it('keeps the latest role per name and band in force on the date', () => {
    const roles = [
      role('a'),
      role('b', { effectiveDate: '2026-01-01', hourlyRate: 60 }),
      role('c', { effectiveDate: '2027-01-01', hourlyRate: 70 }),
      role('d', { band: 'Senior' }),
    ];
    expect(rolesInForceOn(roles, '2026-06-15').map((r) => r.id)).toEqual(['b', 'd']);
  });

  it('drops archived roles', () => {
    const roles = [role('a'), role('b', { effectiveDate: '2026-01-01', archived: true })];
    expect(rolesInForceOn(roles, '2026-06-15').map((r) => r.id)).toEqual(['a']);
  });
});
