// Developer-only routes. They answer 404 anywhere but the local emulator and the local API (npm run dev:local).
import { SeedRefusedError, seedSample } from '../../db/seed';
import { ApiError } from '../access';
import type { Route } from '../router';

const runningLocally = (): boolean =>
  process.env.FUNCTIONS_EMULATOR === 'true' || process.env.AGENCYOS_LOCAL_API === 'true';

/** Routes for local development: reseeding Postgres with the sample data. */
export const devRoutes: Route<undefined>[] = [
  {
    method: 'POST',
    pattern: /^\/dev\/seed$/,
    access: [['admin', 'view']],
    run: async ({ db }) => {
      if (!runningLocally()) throw new ApiError(404, 'Not found.');
      try {
        return { seeded: await seedSample(db) };
      } catch (error) {
        if (error instanceof SeedRefusedError) {
          throw new ApiError(
            409,
            `${error.message} Reseed it from functions/ with npm run db:seed -- --confirm-empty if you mean to.`,
          );
        }
        throw error;
      }
    },
  },
];
