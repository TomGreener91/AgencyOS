import { describe, expect, it } from 'vitest';
import { db } from '../src/admin';
import { clearFirestore } from './setup';

describe('functions test harness', () => {
  it('writes through the Admin SDK and clears the test emulator', async () => {
    const probe = db.doc('probe/one');

    await probe.set({ ok: true });
    const written = await probe.get();
    expect(written.data()).toEqual({ ok: true });

    await clearFirestore();
    const cleared = await probe.get();
    expect(cleared.exists).toBe(false);
  });
});
