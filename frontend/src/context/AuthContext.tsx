import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AUTH_EXPIRED_EVENT,
  AUTH_REFRESHED_EVENT,
  clearAuthToken,
  expireSession,
  getAuthToken,
  getRefreshToken,
  refreshSession,
  revokeSession,
  setAuthToken,
  setSession,
} from '@/services/api';

const AUDIO_STATE_KEY = 'loca.audioState.v1';
/** Оновлюємо access-токен заздалегідь, коли до кінця його дії лишилось менше за цей час */
const REFRESH_AHEAD_MS = 2 * 60_000;

type JwtPayload = {
  userId?: string;
  email?: string;
  sub?: string;
  exp?: number;
  iat?: number;
};

export type AuthUser = {
  userId: string;
  email: string;
  expiresAt?: number;
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
};

type AuthContextValue = AuthState & {
  signIn: (token: string, refreshToken?: string) => void;
  logout: () => void;
  refreshAuth: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const payload = token.split('.')[1];

    if (!payload) {
      return null;
    }

    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = atob(padded);

    return JSON.parse(decoded) as JwtPayload;
  } catch {
    return null;
  }
}

function isTokenExpired(payload: JwtPayload | null) {
  if (!payload?.exp) {
    return false;
  }

  return payload.exp * 1000 <= Date.now();
}

/** allowExpired — для простроченого access-токена, коли є refresh-токен: сесію ще можна оновити. */
function buildUser(token: string, allowExpired = false): AuthUser | null {
  const payload = decodeJwtPayload(token);

  if (!payload || (!allowExpired && isTokenExpired(payload))) {
    return null;
  }

  const userId = payload.userId ?? payload.sub;
  const email = payload.email ?? 'Користувач';

  if (!userId) {
    return null;
  }

  return {
    userId,
    email,
    expiresAt: payload.exp ? payload.exp * 1000 : undefined,
  };
}

/** Якщо access-токен прострочений або скоро прострочиться — оновлюємо сесію refresh-токеном. */
async function refreshIfExpiring() {
  const token = getAuthToken();
  if (!token || !getRefreshToken()) return;

  const exp = decodeJwtPayload(token)?.exp;
  if (!exp || exp * 1000 - Date.now() > REFRESH_AHEAD_MS) return;

  if ((await refreshSession()) === 'rejected') {
    expireSession();
  }
}

function readAuthState(): AuthState {
  const token = getAuthToken();

  if (!token) {
    return {
      token: null,
      user: null,
      isAuthenticated: false,
    };
  }

  const user = buildUser(token, getRefreshToken() !== null);

  if (!user) {
    clearAuthToken();

    return {
      token: null,
      user: null,
      isAuthenticated: false,
    };
  }

  return {
    token,
    user,
    isAuthenticated: true,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(() => readAuthState());

  const refreshAuth = () => {
    setAuthState(readAuthState());
  };

  const signIn = (token: string, refreshToken?: string) => {
    const user = buildUser(token);

    // Не вважаємо користувача автентифікованим, якщо токен недійсний або прострочений
    if (!user) {
      clearAuthToken();
      setAuthState({ token: null, user: null, isAuthenticated: false });
      throw new Error('Отримано недійсний токен авторизації.');
    }

    if (refreshToken) {
      setSession({ token, refreshToken });
    } else {
      setAuthToken(token);
    }
    setAuthState({
      token,
      user,
      isAuthenticated: true,
    });
  };

  const logout = () => {
    // Відкликаємо refresh-токен на сервері, щоб ним більше не можна було скористатися
    const refreshToken = getRefreshToken();
    if (refreshToken) revokeSession(refreshToken);
    clearAuthToken();
    // Черга відтворення не повинна переходити до наступного користувача
    localStorage.removeItem(AUDIO_STATE_KEY);
    const audio = document.getElementById('global-audio-player') as HTMLAudioElement | null;
    audio?.pause();
    setAuthState({
      token: null,
      user: null,
      isAuthenticated: false,
    });
  };

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'loca.authToken') {
        refreshAuth();
      }
    };

    // Сервер повернув 401 — токен більше недійсний
    const handleExpired = () => {
      setAuthState({ token: null, user: null, isAuthenticated: false });
    };

    // Сесію оновлено (у цій вкладці) — підхоплюємо новий токен
    const handleRefreshed = () => refreshAuth();

    // Оновлюємо access-токен до того, як він протермінується, — і одразу, якщо вже протермінований
    void refreshIfExpiring();
    const interval = window.setInterval(() => {
      void refreshIfExpiring();
      const current = getAuthToken();
      if (current && !buildUser(current, getRefreshToken() !== null)) {
        refreshAuth();
      }
    }, 60_000);

    window.addEventListener('storage', handleStorage);
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    window.addEventListener(AUTH_REFRESHED_EVENT, handleRefreshed);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
      window.removeEventListener(AUTH_REFRESHED_EVENT, handleRefreshed);
      window.clearInterval(interval);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...authState,
      signIn,
      logout,
      refreshAuth,
    }),
    [authState],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
}