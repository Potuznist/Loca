const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

const AUTH_TOKEN_KEY = 'loca.authToken';
const REFRESH_TOKEN_KEY = 'loca.refreshToken';

/** Подія, яку слухає AuthContext: сесія закінчилась (сервер відхилив і access-, і refresh-токен). */
export const AUTH_EXPIRED_EVENT = 'loca:auth-expired';
/** Подія, яку слухає AuthContext: сесію оновлено новою парою токенів. */
export const AUTH_REFRESHED_EVENT = 'loca:auth-refreshed';

/** Пара токенів сесії з /api/auth/login, /register, /refresh. */
export type AuthTokens = {
  token: string;
  refreshToken: string;
};

export type ApiValidationErrors = Record<string, string[]>;

export type ApiErrorDetails = {
  message: string;
  errors?: ApiValidationErrors;
};

export class ApiError extends Error {
  readonly status: number;
  readonly details: ApiErrorDetails;

  constructor(status: number, details: ApiErrorDetails) {
    super(details.message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setSession({ token, refreshToken }: AuthTokens) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

/** Прибирає обидва токени сесії. */
export function clearAuthToken() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

/** Сесію не відновити — виходимо з акаунта в усіх місцях застосунку. */
export function expireSession() {
  clearAuthToken();
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
}

/**
 * Результат оновлення сесії:
 * refreshed — є нова пара токенів; rejected — сервер відхилив refresh-токен (або його немає);
 * unavailable — сервер недоступний, вихід через збій мережі був би помилкою.
 */
export type RefreshOutcome = 'refreshed' | 'rejected' | 'unavailable';

let refreshInFlight: Promise<RefreshOutcome> | null = null;

/** Оновлює сесію refresh-токеном. Паралельні виклики (кілька 401 одночасно) чекають на один запит. */
export function refreshSession(): Promise<RefreshOutcome> {
  refreshInFlight ??= requestNewTokens().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function requestNewTokens(): Promise<RefreshOutcome> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return 'rejected';

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    return 'unavailable';
  }

  if (response.ok) {
    setSession((await response.json()) as AuthTokens);
    window.dispatchEvent(new Event(AUTH_REFRESHED_EVENT));
    return 'refreshed';
  }

  // Інша вкладка встигла оновити сесію цим самим токеном — користуємось її результатом
  if (getRefreshToken() !== refreshToken) return 'refreshed';

  return response.status === 401 || response.status === 400 ? 'rejected' : 'unavailable';
}

/** Відкликає refresh-токен на сервері під час виходу. Помилки ігноруємо — локально сесію вже прибрано. */
export function revokeSession(refreshToken: string) {
  void fetch(`${API_BASE_URL}/api/auth/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).catch(() => undefined);
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function resolveErrorMessage(body: unknown) {
  if (typeof body === 'string') {
    return body;
  }

  if (body && typeof body === 'object') {
    const maybeObject = body as { title?: unknown; message?: unknown };

    if (typeof maybeObject.title === 'string') {
      return maybeObject.title;
    }

    if (typeof maybeObject.message === 'string') {
      return maybeObject.message;
    }
  }

  return 'Request failed';
}

function extractValidationErrors(body: unknown): ApiValidationErrors | undefined {
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const maybeObject = body as { errors?: unknown };

  if (!maybeObject.errors || typeof maybeObject.errors !== 'object') {
    return undefined;
  }

  const validationErrors: ApiValidationErrors = {};

  for (const [field, value] of Object.entries(maybeObject.errors as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      const messages = value.filter((item): item is string => typeof item === 'string');

      if (messages.length > 0) {
        validationErrors[field] = messages;
      }
    }
  }

  return Object.keys(validationErrors).length > 0 ? validationErrors : undefined;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, isRetry = false): Promise<T> {
  const token = getAuthToken();

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new Error('Не вдалося з’єднатися з сервером. Перевірте підключення до інтернету або чи запущено бекенд.');
  }

  const body = await readResponseBody(response);

  if (!response.ok) {
    // Access-токен відхилено (прострочений) — один раз оновлюємо сесію і повторюємо запит.
    // Ендпоінти /api/auth самі видають токени, їх не повторюємо.
    if (response.status === 401 && token && !path.toLowerCase().startsWith('/api/auth/')) {
      // Поки запит летів, сесію вже оновив інший запит — досить повторити з новим токеном
      const alreadyRefreshed = getAuthToken() !== token && getAuthToken() !== null;
      let outcome: RefreshOutcome = 'rejected';
      if (!isRetry) {
        outcome = alreadyRefreshed ? 'refreshed' : await refreshSession();
      }
      if (outcome === 'refreshed') {
        return apiRequest<T>(path, init, true);
      }
      if (outcome === 'rejected') {
        expireSession();
      }
    }

    throw new ApiError(response.status, {
      message: resolveErrorMessage(body),
      errors: extractValidationErrors(body),
    });
  }

  return body as T;
}