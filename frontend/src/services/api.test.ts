import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, AUTH_EXPIRED_EVENT, AUTH_REFRESHED_EVENT, apiRequest, getAuthToken, getRefreshToken, setAuthToken, setSession } from './api';

function jsonResponse(status: number, body: unknown) {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('attaches the bearer token and parses JSON', async () => {
    setAuthToken('token-123');
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    const result = await apiRequest<{ ok: boolean }>('/api/test');

    expect(result).toEqual({ ok: true });
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer token-123');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('does not send Authorization without a token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await apiRequest('/api/test');

    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('returns null for an empty body', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiRequest('/api/test')).resolves.toBeNull();
  });

  it('clears the token and emits the auth-expired event on 401 without a refresh token', async () => {
    setAuthToken('stale');
    const listener = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, listener);
    fetchMock.mockResolvedValue(jsonResponse(401, { message: 'Unauthorized' }));

    await expect(apiRequest('/api/test')).rejects.toMatchObject({ status: 401 });

    expect(getAuthToken()).toBeNull();
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(AUTH_EXPIRED_EVENT, listener);
  });

  it('exposes validation errors from a 400 response', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, {
      title: 'One or more validation errors occurred.',
      errors: { Email: ['The Email field is not a valid e-mail address.'], Bad: 'not-an-array' },
    }));

    const error = await apiRequest('/api/test').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.message).toBe('One or more validation errors occurred.');
    expect(apiError.details.errors).toEqual({ Email: ['The Email field is not a valid e-mail address.'] });
  });

  it('uses the message field when there is no title', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { message: 'Email already exists.' }));

    await expect(apiRequest('/api/test')).rejects.toThrow('Email already exists.');
  });

  it('throws a friendly error when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiRequest('/api/test')).rejects.toThrow(/з’єднатися з сервером/);
  });

  describe('refresh tokens', () => {
    const urlOf = (input: Parameters<typeof fetch>[0]) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const authHeader = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;

    it('refreshes the session on 401 and retries the request with the new token', async () => {
      setSession({ token: 'expired', refreshToken: 'refresh-1' });
      const refreshed = vi.fn();
      window.addEventListener(AUTH_REFRESHED_EVENT, refreshed);
      fetchMock.mockImplementation(async (input, init) => {
        if (urlOf(input).endsWith('/api/auth/refresh')) {
          expect(JSON.parse(String(init?.body))).toEqual({ refreshToken: 'refresh-1' });
          return jsonResponse(200, { token: 'fresh', refreshToken: 'refresh-2' });
        }
        return authHeader(init) === 'Bearer fresh' ? jsonResponse(200, { ok: true }) : jsonResponse(401, {});
      });

      await expect(apiRequest('/api/test')).resolves.toEqual({ ok: true });

      expect(getAuthToken()).toBe('fresh');
      expect(getRefreshToken()).toBe('refresh-2');
      expect(refreshed).toHaveBeenCalledOnce();
      window.removeEventListener(AUTH_REFRESHED_EVENT, refreshed);
    });

    it('uses one refresh request for parallel 401 responses', async () => {
      setSession({ token: 'expired', refreshToken: 'refresh-1' });
      fetchMock.mockImplementation(async (input, init) => {
        if (urlOf(input).endsWith('/api/auth/refresh')) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          return jsonResponse(200, { token: 'fresh', refreshToken: 'refresh-2' });
        }
        return authHeader(init) === 'Bearer fresh' ? jsonResponse(200, { ok: true }) : jsonResponse(401, {});
      });

      await Promise.all([apiRequest('/api/a'), apiRequest('/api/b'), apiRequest('/api/c')]);

      const refreshCalls = fetchMock.mock.calls.filter(([input]) => urlOf(input).endsWith('/api/auth/refresh'));
      expect(refreshCalls).toHaveLength(1);
    });

    it('logs out when the refresh token is rejected', async () => {
      setSession({ token: 'expired', refreshToken: 'revoked' });
      const expired = vi.fn();
      window.addEventListener(AUTH_EXPIRED_EVENT, expired);
      fetchMock.mockResolvedValue(jsonResponse(401, {}));

      await expect(apiRequest('/api/test')).rejects.toMatchObject({ status: 401 });

      expect(getAuthToken()).toBeNull();
      expect(getRefreshToken()).toBeNull();
      expect(expired).toHaveBeenCalledOnce();
      window.removeEventListener(AUTH_EXPIRED_EVENT, expired);
    });

    it('keeps the session when the refresh request fails on the network', async () => {
      setSession({ token: 'expired', refreshToken: 'refresh-1' });
      const expired = vi.fn();
      window.addEventListener(AUTH_EXPIRED_EVENT, expired);
      fetchMock.mockImplementation(async (input) => {
        if (urlOf(input).endsWith('/api/auth/refresh')) throw new TypeError('Failed to fetch');
        return jsonResponse(401, {});
      });

      await expect(apiRequest('/api/test')).rejects.toMatchObject({ status: 401 });

      expect(getRefreshToken()).toBe('refresh-1');
      expect(expired).not.toHaveBeenCalled();
      window.removeEventListener(AUTH_EXPIRED_EVENT, expired);
    });

    it('retries only once and logs out when the new token is rejected too', async () => {
      setSession({ token: 'expired', refreshToken: 'refresh-1' });
      fetchMock.mockImplementation(async (input) =>
        urlOf(input).endsWith('/api/auth/refresh')
          ? jsonResponse(200, { token: 'fresh', refreshToken: 'refresh-2' })
          : jsonResponse(401, {}));

      await expect(apiRequest('/api/test')).rejects.toMatchObject({ status: 401 });

      const refreshCalls = fetchMock.mock.calls.filter(([input]) => urlOf(input).endsWith('/api/auth/refresh'));
      expect(refreshCalls).toHaveLength(1);
      expect(getAuthToken()).toBeNull();
    });

    it('does not try to refresh for auth endpoints', async () => {
      setSession({ token: 'old', refreshToken: 'refresh-1' });
      fetchMock.mockResolvedValue(jsonResponse(401, { message: 'Invalid credentials.' }));

      await expect(apiRequest('/api/Auth/login', { method: 'POST' })).rejects.toThrow('Invalid credentials.');

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(getRefreshToken()).toBe('refresh-1');
    });
  });
});
