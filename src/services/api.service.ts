import { brand } from '@/branding';
import { apiBaseUrl, currentSignIn } from '@/lib/firebase';

/** A failed API call, carrying the message the API wrote for the person using the app. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** True when the message was written by the API itself, not a fallback for an unreadable reply. */
    readonly fromApi = false,
  ) {
    super(message);
  }
}

const UNAUTHORISED = 401;
/** Status of an ApiRequestError when the server never answered: unreachable, or slower than the timeout. */
export const NO_REPLY = 0;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

/** Options for one call. `timeoutMs` gives up on a server that has not answered by then. */
export interface RequestOptions {
  timeoutMs?: number;
}

/** Calls the API as the signed-in user, retrying once with a fresh token when the sign-in is refused. */
async function request<T>(
  method: Method,
  url: string,
  json?: { body: unknown },
  options: RequestOptions = {},
): Promise<T> {
  const user = currentSignIn();
  if (!user) throw new ApiRequestError(UNAUTHORISED, `Sign in to use ${brand.name}.`);
  const signal = options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined;
  const send = async (freshToken: boolean) => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${await user.getIdToken(freshToken)}`,
    };
    const init: RequestInit = json
      ? {
          method,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(json.body),
        }
      : { headers };
    try {
      return await fetch(url, signal ? { ...init, signal } : init);
    } catch {
      throw new ApiRequestError(
        NO_REPLY,
        signal?.aborted
          ? `The ${brand.name} server took too long to answer.`
          : `Can't reach the ${brand.name} server.`,
      );
    }
  };

  let response = await send(false);
  if (response.status === UNAUTHORISED) response = await send(true);
  const body: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (body as { error?: unknown }).error;
    throw new ApiRequestError(
      response.status,
      typeof message === 'string' ? message : 'Something went wrong. Try again.',
      typeof message === 'string',
    );
  }
  return body as T;
}

/**
 * Reads from the Postgres-backed API as the signed-in user; throws ApiRequestError with a message to show.
 * A refused sign-in is retried once with a freshly issued token, in case the cached one went stale.
 */
export async function apiGet<T>(
  path: string,
  query: Record<string, string | number | undefined> = {},
  options: RequestOptions = {},
): Promise<T> {
  const params = new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]],
    ),
  );
  return request<T>(
    'GET',
    `${apiBaseUrl}${path}${params.size ? `?${params}` : ''}`,
    undefined,
    options,
  );
}

/** Writes to the Postgres-backed API with a JSON body, under the same token, retry and error rules as apiGet. */
export async function apiSend<T>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  return request<T>(method, `${apiBaseUrl}${path}`, { body });
}
