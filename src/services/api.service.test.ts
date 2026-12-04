import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, apiGet, apiSend } from '@/services/api.service';

const { getIdToken } = vi.hoisted(() => ({
  getIdToken: vi.fn<(fresh?: boolean) => Promise<string>>(),
}));

vi.mock('@/lib/firebase', () => ({
  apiBaseUrl: 'http://api.test',
  currentSignIn: () => ({ email: 'ron@agency.com', getIdToken }),
}));

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
  getIdToken.mockReset();
});

describe('apiGet when the server does not answer', () => {
  it('turns a network failure into a status 0 error', async () => {
    getIdToken.mockResolvedValue('token-1');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    await expect(apiGet('/me')).rejects.toMatchObject({
      status: 0,
      message: "Can't reach the AgencyOS server.",
    });
  });

  it('gives up after timeoutMs with a status 0 error', async () => {
    getIdToken.mockResolvedValue('token-1');
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      ),
    );

    await expect(apiGet('/me', {}, { timeoutMs: 10 })).rejects.toMatchObject({
      status: 0,
      message: 'The AgencyOS server took too long to answer.',
    });
  });
});

describe('apiGet', () => {
  it('sends the sign-in token and the query, and returns the body', async () => {
    getIdToken.mockResolvedValue('token-1');
    const fetchMock = vi.fn(() => reply(200, { people: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiGet('/crm/people', { limit: 5, skip: undefined })).resolves.toEqual({
      people: [],
    });
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/crm/people?limit=5', {
      headers: { Authorization: 'Bearer token-1' },
    });
  });

  it('retries once with a fresh token when the sign-in is refused', async () => {
    getIdToken.mockImplementation((fresh) => Promise.resolve(fresh ? 'fresh' : 'stale'));
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => reply(401, { error: 'expired' }))
      .mockImplementationOnce(() => reply(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiGet('/crm/people')).resolves.toEqual({ ok: true });
    expect(getIdToken).toHaveBeenLastCalledWith(true);
  });

  it('throws the message the API wrote', async () => {
    getIdToken.mockResolvedValue('token');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => reply(403, { error: 'You do not have access to this page.' })),
    );

    await expect(apiGet('/crm/people')).rejects.toEqual(
      new ApiRequestError(403, 'You do not have access to this page.', true),
    );
  });
});

describe('apiSend', () => {
  it('sends a JSON body with the sign-in token', async () => {
    getIdToken.mockResolvedValue('token-1');
    const fetchMock = vi.fn(() => reply(200, { saved: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiSend('PUT', '/crm/people/p1', { name: 'Ann' })).resolves.toEqual({
      saved: true,
    });
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/crm/people/p1', {
      method: 'PUT',
      headers: { Authorization: 'Bearer token-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ann' }),
    });
  });

  it('accepts an empty 204 answer', async () => {
    getIdToken.mockResolvedValue('token-1');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
    );

    await expect(apiSend('POST', '/crm/write-sets', {})).resolves.toEqual({});
  });

  it('retries a refused send once with a fresh token', async () => {
    getIdToken.mockImplementation((fresh) => Promise.resolve(fresh ? 'fresh' : 'stale'));
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => reply(401, { error: 'expired' }))
      .mockImplementationOnce(() => reply(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiSend('POST', '/crm/people', { name: 'Ann' })).resolves.toEqual({ ok: true });
    expect(getIdToken).toHaveBeenLastCalledWith(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
