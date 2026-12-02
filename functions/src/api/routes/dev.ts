// Developer-only routes. They answer 404 anywhere but the local emulator.
import { seedSample } from '../../db/seed';
import { ApiError } from '../access';
import type { Route } from '../router';

/** Routes for local development: reseeding Postgres with the sample data. */
export const devRoutes: Route<undefined>[] = [
  {
    method: 'POST',
    pattern: /^\/dev\/seed$/,
    access: [['admin', 'view']],
    run: async ({ db }) => {
      if (process.env.FUNCTIONS_EMULATOR !== 'true') throw new ApiError(404, 'Not found.');
      return { seeded: await seedSample(db) };
    },
  },
];
