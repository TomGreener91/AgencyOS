import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedSampleData } from '@/services/devSeed.service';

const { apiSend } = vi.hoisted(() => ({
  apiSend: vi.fn(() => Promise.resolve({})),
}));

vi.mock('@/services/api.service', () => ({ apiSend }));

beforeEach(() => vi.clearAllMocks());

describe('dev seeding', () => {
  it('seedSampleData calls POST /dev/seed and nothing else', async () => {
    await seedSampleData();

    expect(apiSend).toHaveBeenCalledOnce();
    expect(apiSend).toHaveBeenCalledWith('POST', '/dev/seed');
  });

  it('lets an API failure reach the caller', async () => {
    apiSend.mockRejectedValueOnce(new Error('boom'));

    await expect(seedSampleData()).rejects.toThrow('boom');
  });
});
