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

const UNAUTHORISED = 401;

/**
 * Reads from the Postgres-backed API as the signed-in user; throws ApiRequestError with a message to show.
 * A refused sign-in is retried once with a freshly issued token, in case the cached one went stale.
 */
export async function apiGet<T>(
  path: string,
  query: Record<string, string | number | undefined> = {},
): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new ApiRequestError(UNAUTHORISED, 'Sign in to use AgencyOS.');
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]],
    ),
  );
  const url = `${apiBaseUrl}${path}${params.size ? `?${params}` : ''}`;
  const send = async (freshToken: boolean) =>
    fetch(url, {
      headers: { Authorization: `Bearer ${await user.getIdToken(freshToken)}` },
    });

  let response = await send(false);
  if (response.status === UNAUTHORISED) response = await send(true);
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
