import { apiRequest, type AuthTokens } from './api';

type LoginRequest = {
  email: string;
  password: string;
};

type RegisterRequest = LoginRequest & {
  name?: string;
};

export async function login(payload: LoginRequest) {
  const response = await apiRequest<AuthTokens>('/api/Auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  return response;
}

export async function register(payload: RegisterRequest) {
  return apiRequest<AuthTokens>('/api/Auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Реєстрація одразу повертає пару токенів — окремий вхід не потрібен. */
export async function registerAndLogin(payload: RegisterRequest) {
  return register(payload);
}