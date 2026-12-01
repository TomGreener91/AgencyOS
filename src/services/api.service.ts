import { apiBaseUrl, auth } from '@/lib/firebase';

/** A failed API call, carrying the message the API wrote for the person using the app. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Reads from the Postgres-backed API as the signed-in user; throws ApiRequestError with a message to show.
 */
export async function apiGet<T>(
  path: string,
  query: Record<string, string | number | undefined> = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiRequestError(401, 'Sign in to use AgencyOS.');
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]],
    ),
  );
  const response = await fetch(`${apiBaseUrl}${path}${params.size ? `?${params}` : ''}`, {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
  });
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (body as { error?: unknown }).error;
    throw new ApiRequestError(
      response.status,
      typeof message === 'string' ? message : 'Something went wrong. Try again.',
    );
  }
  return body as T;
}
