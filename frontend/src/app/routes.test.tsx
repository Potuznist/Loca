import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation, useRoutes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { routes } from './routes';

// Старі адреси дубльованих сторінок мають вести на канонічні

function fakeToken() {
  const payload = btoa(JSON.stringify({ userId: 'u1', email: 'qa@loca.test', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `header.${payload}.signature`;
}

// Data-router (createMemoryRouter) у jsdom падає на AbortSignal, тож рендеримо той самий
// масив маршрутів через useRoutes у звичайному MemoryRouter
let currentPath = '';
function App() {
  currentPath = useLocation().pathname;
  return useRoutes(routes);
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.setItem('loca.authToken', fakeToken());
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  localStorage.clear();
});

describe('legacy route redirects', () => {
  it.each([
    ['/liked-songs', '/library/liked-songs'],
    ['/playlists', '/library/playlists'],
    ['/listener-memories', '/memories'],
    ['/change-language', '/languages'],
    ['/album', '/library/albums'],
  ])('%s → %s', async (from, to) => {
    await act(async () => {
      root.render(
        <AuthProvider>
          <MemoryRouter initialEntries={[from]}>
            <App />
          </MemoryRouter>
        </AuthProvider>,
      );
    });
    // <Navigate> переходить в ефекті — чекаємо оновлення адреси
    for (let i = 0; i < 20 && currentPath !== to; i++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    expect(currentPath).toBe(to);
  });
});
