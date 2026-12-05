import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackResponseDto } from '@/services/tracks';

// Smoke-тести: сторінки монтуються з даними API (замоканими) і показують основні блоки.
// Не перевіряють верстку — лише що розбиття на компоненти нічого не зламало.

const track: TrackResponseDto = {
  id: 't1',
  title: 'Нічний Київ',
  artistName: 'Гурт',
  duration: 120,
  locationName: 'Kyiv',
  streamUrl: 'https://cdn/t1.mp3',
  coverImageUrl: null,
  legend: 'Історія пісні',
  isLiked: false,
};

vi.mock('@/services/tracks', () => ({
  getNearbyTracks: vi.fn(async () => [track]),
  getFeaturedLegends: vi.fn(async () => [track]),
  getRandomTrack: vi.fn(async () => track),
  getTrack: vi.fn(async () => track),
  toggleTrackLike: vi.fn(async () => ({ isLiked: true })),
  getFeed: vi.fn(async () => ({ tracks: [track], hasMore: false, city: 'Kyiv' })),
}));
vi.mock('@/services/albums', () => ({
  getAlbums: vi.fn(async () => [{ id: 'a1', title: 'Альбом', artistName: 'Гурт', coverImageUrl: null }]),
}));
vi.mock('@/services/memories', () => ({
  getMemoriesCarousel: vi.fn(async () => [{
    trackId: 't1', title: 'Нічний Київ', artistName: 'Гурт', memoryId: 'm1', memoryContent: 'Спогад слухача', createdAt: '',
  }]),
  getAllMemories: vi.fn(async () => [{ id: 'm1', trackId: 't1', userId: 'u', username: 'u', content: 'Спогад слухача', createdAt: '' }]),
  getMyMemory: vi.fn(async () => null),
  createMemory: vi.fn(),
}));
vi.mock('@/services/users', () => ({
  getProfile: vi.fn(async () => ({ email: 'qa@loca.test', city: 'Kyiv' })),
  updateLocation: vi.fn(),
  updateProfile: vi.fn(),
}));
vi.mock('@/services/playlists', () => ({
  getPlaylists: vi.fn(async () => []),
  createPlaylist: vi.fn(),
  addTrackToPlaylist: vi.fn(),
  removeTrackFromPlaylist: vi.fn(),
}));

import { AuthProvider } from '@/context/AuthContext';
import { useAudioStore } from '@/stores/audioStore';
import Home from './home/Home';
import LocalArtistsFeed from './home/LocalArtistsFeed';
import NowPlaying from './player/NowPlaying';
import Settings from './profile/Settings';

// Мінімальний JWT, який AuthContext вважає дійсним
function fakeToken() {
  const payload = btoa(JSON.stringify({ userId: 'u1', email: 'qa@loca.test', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `header.${payload}.signature`;
}

let container: HTMLDivElement;
let root: Root;

async function render(ui: React.ReactNode, path: string) {
  await act(async () => {
    root.render(
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </AuthProvider>,
    );
  });
  // Даємо ланцюжкам промісів із замоканих сервісів завершитися (деякі запити послідовні)
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// Чекаємо тексту (наприклад, після exit-анімації framer-motion), а не фіксовану паузу
async function waitForText(text: string, timeoutMs = 3000) {
  const start = Date.now();
  while (!(container.textContent ?? '').includes(text)) {
    if (Date.now() - start > timeoutMs) throw new Error(`Text not found: ${text}
${container.textContent}`);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  }
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
    unobserve() {}
  });
});

beforeEach(() => {
  // restoreMocks скидає шпигуни після кожного тесту, тож ставимо їх щоразу
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  localStorage.clear();
  localStorage.setItem('loca.authToken', fakeToken());
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** Кнопки й посилання без тексту мають мати підпис для скрінрідерів. */
function unlabeledControls(): string[] {
  return [...document.body.querySelectorAll('button, a')]
    .filter((el) => !el.getAttribute('aria-label') && !el.textContent?.trim())
    .map((el) => el.outerHTML.slice(0, 80));
}

describe('page smoke tests', () => {
  it('Home renders all sections', async () => {
    await render(<Home />, '/home');

    const text = container.textContent ?? '';
    for (const heading of ['Нові треки', 'Музика поруч', 'Популярні альбоми', 'Спогади слухачів', 'Легенди пісень', 'Бібліотека']) {
      expect(text).toContain(heading);
    }
    expect(text).toContain('Спогад слухача');
    expect(container.querySelector('a[href="/library/albums/a1"]')).not.toBeNull();
    // Банер бере місто з профілю, а не захардкоджений Львів
    expect(text).toContain('Нові треки від артистів міста Kyiv');
    expect(text).not.toContain('Львова');
    // «Локальних новинок» ще немає — банер і «Усі» ведуть у справжню стрічку
    expect(container.querySelector('a[href="/local-news"]')).toBeNull();
    expect(container.querySelectorAll('a[href="/feed"]').length).toBeGreaterThanOrEqual(3);
  });

  it('NowPlaying full screen shows the track, memory and opens the legend', async () => {
    const audio = document.createElement('audio');
    useAudioStore.setState({ currentTrack: track, currentPlaylist: [track], currentIndex: 0, isInitialized: true, audioElement: audio });

    await render(<NowPlaying />, '/now-playing');

    expect(container.textContent).toContain('Нічний Київ');
    // Без обкладинки — заглушка, а не бите зображення
    expect(container.querySelector('[role="img"][aria-label="Нічний Київ cover"]')).not.toBeNull();
    expect(container.querySelector('img[alt="Нічний Київ cover"]')).toBeNull();
    expect(unlabeledControls()).toEqual([]);
    expect(container.querySelector('button[aria-label="Відтворити"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Перемішати"]')?.getAttribute('aria-pressed')).toBe('false');
    await waitForText('Спогад слухача');

    const legendButton = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Легенда');
    await act(async () => legendButton!.click());
    expect(document.body.textContent).toContain('Історія пісні');
  });

  it('NowPlaying mini player renders controls', async () => {
    useAudioStore.setState({ currentTrack: track, isInitialized: true, audioElement: document.createElement('audio') });

    await render(<NowPlaying hasBottomNav />, '/home');

    expect(container.querySelector('a[href="/now-playing"]')?.textContent).toContain('Нічний Київ');
    expect(container.querySelector('button[title="Додати до плейлиста"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Додати спогад"]')).not.toBeNull();
    expect(unlabeledControls()).toEqual([]);
  });

  it('LocalArtistsFeed renders a slide for the city', async () => {
    await render(<LocalArtistsFeed />, '/feed');

    expect(container.querySelector('[data-index="0"]')).not.toBeNull();
    expect(container.textContent).toContain('Kyiv');
    expect(container.textContent).toContain('Нічний Київ');
  });

  it('Settings marks unfinished options as coming soon instead of fake toggles', async () => {
    await render(<Settings />, '/settings');

    const text = container.textContent ?? '';
    for (const label of ['Автовідтворення', 'Плавні переходи', 'Push-сповіщення', 'Email-розсилка', 'Приватний режим', 'Очистити кеш']) {
      const row = [...container.querySelectorAll('[aria-disabled="true"]')].find((el) => el.textContent?.includes(label));
      expect(row?.textContent, label).toContain('Скоро');
    }
    expect(text).not.toContain('245 МБ');
    // Версія береться з package.json, а не вигадана
    expect(text).toContain(`Версія ${__APP_VERSION__}`);
    expect(text).not.toContain('2.4.1');
    // Робочі пункти лишаються клікабельними
    expect(container.querySelector('a[href="/change-password"]')).not.toBeNull();
    expect([...container.querySelectorAll('button')].some((b) => b.textContent?.includes('Вийти з акаунта'))).toBe(true);
  });
});
