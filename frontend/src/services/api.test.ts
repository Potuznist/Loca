import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, AUTH_EXPIRED_EVENT, apiRequest, getAuthToken, setAuthToken } from './api';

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

  it('clears the token and emits the auth-expired event on 401', async () => {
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
});
