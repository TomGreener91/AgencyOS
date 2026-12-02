import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedEmptyEmulator, seedSampleData } from '@/services/devSeed.service';

const { apiSend, seedDatabase, wipeDatabase, getStaff } = vi.hoisted(() => ({
  apiSend: vi.fn(() => Promise.resolve({})),
  seedDatabase: vi.fn(() => Promise.resolve()),
  wipeDatabase: vi.fn(() => Promise.resolve()),
  getStaff: vi.fn(() => Promise.resolve([] as unknown[])),
}));

vi.mock('@/lib/firebase', () => ({ usingEmulators: true }));
vi.mock('@/services/api.service', () => ({ apiSend }));
vi.mock('@/services/data.service', () => ({
  dataService: { seedDatabase, wipeDatabase, getStaff },
}));

beforeEach(() => vi.clearAllMocks());

describe('dev seeding', () => {
  it('the first-sign-in emulator seed touches Firestore only', async () => {
    await expect(seedEmptyEmulator()).resolves.toBe(true);

    expect(seedDatabase).toHaveBeenCalledOnce();
    expect(apiSend).not.toHaveBeenCalled();
  });

  it('the Maintenance reseed also reseeds Postgres', async () => {
    await seedSampleData({ wipe: true, postgres: true });

    expect(apiSend).toHaveBeenCalledWith('POST', '/dev/seed');
  });
});
