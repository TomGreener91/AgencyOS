import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/db/client';
import { seedSample } from '../../src/db/seed';
import { localTokenVerifier } from '../../src/local/localTokens';
import { freshDb } from './pglite';

let db: Db;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await freshDb());
  await seedSample(db);
});
afterAll(() => close());

describe('localTokenVerifier', () => {
  const verify = (token: string) => localTokenVerifier(() => db)(token);

  it('signs in a sample staff member by email, in any case', async () => {
    await expect(verify('local:Ron@Agency.com')).resolves.toMatchObject({
      email: 'ron@agency.com',
    });
  });

  it('refuses an email no staff member has', async () => {
    await expect(verify('local:stranger@example.com')).rejects.toThrow();
  });

  it('refuses any token that is not a local one', async () => {
    await expect(verify('ron@agency.com')).rejects.toThrow();
  });
});
