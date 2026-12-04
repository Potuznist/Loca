import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Track } from '../types';
import { getTrack } from '../services/tracks';

export interface AudioState {
  currentTrack: Track | null;
  currentPlaylist: Track[];
  currentIndex: number;
  isShuffleEnabled: boolean;
  isPlaying: boolean;
  isInitialized: boolean;
  isRepeating: boolean;
  duration: number;
  currentTime: number;
  volume: number;
  audioElement: HTMLAudioElement | null;

  // Actions
  setAudioElement: (element: HTMLAudioElement | null) => void;
  setContextQueue: (tracks: Track[], startIndex: number) => Promise<void>;
  play: (track: Track, streamUrl?: string) => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  toggleShuffle: () => void;
  forward: () => Promise<void>;
  backward: () => Promise<void>;
  pause: () => void;
  togglePlay: () => void;
  toggleRepeat: () => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setIsInitialized: (initialized: boolean) => void;
  stop: () => void;
  syncTrackLikeInContext: (trackId: string, isLiked: boolean) => void;
}

export const useAudioStore = create<AudioState>()(
  persist(
    (set, get) => ({
      currentTrack: null,
      currentPlaylist: [],
      currentIndex: -1,
      isShuffleEnabled: false,
      isPlaying: false,
      isInitialized: false,
      isRepeating: false,
      duration: 0,
      currentTime: 0,
      volume: 1,
      audioElement: null,

      setAudioElement: (element) => set({ audioElement: element }),

      setContextQueue: async (tracks: Track[], startIndex: number) => {
        const trackToPlay = tracks[startIndex];
        if (!trackToPlay) return;
        await loadAndPlay(trackToPlay, tracks, startIndex, { refresh: !trackToPlay.streamUrl });
      },

      play: async (track: Track, streamUrl?: string) => {
        const withUrl = streamUrl ? { ...track, streamUrl } : track;
        await loadAndPlay(withUrl, [withUrl], 0, { refresh: !withUrl.streamUrl });
      },

      playNext: async () => {
        const state = get();
        const { currentPlaylist, currentIndex } = state;
        if (currentPlaylist.length === 0) return;

        let nextIndex: number;
        if (state.isShuffleEnabled && currentPlaylist.length > 1) {
          // Випадковий трек, відмінний від поточного
          do {
            nextIndex = Math.floor(Math.random() * currentPlaylist.length);
          } while (nextIndex === currentIndex);
        } else {
          nextIndex = (currentIndex + 1) % currentPlaylist.length;
        }

        // Посилання у черзі могли протермінуватися (presigned URL живе 60 хв) — оновлюємо
        await loadAndPlay(currentPlaylist[nextIndex], currentPlaylist, nextIndex, { refresh: true });
      },

      playPrevious: async () => {
        const state = get();
        const { currentPlaylist, currentIndex } = state;
        if (currentPlaylist.length === 0) return;

        // Якщо трек грає понад 3 секунди — повертаємося на його початок
        if (state.audioElement && state.audioElement.currentTime > 3) {
          state.seek(0);
          return;
        }

        const prevIndex = currentIndex - 1 < 0 ? currentPlaylist.length - 1 : currentIndex - 1;
        await loadAndPlay(currentPlaylist[prevIndex], currentPlaylist, prevIndex, { refresh: true });
      },

      toggleShuffle: () => set((state) => ({ isShuffleEnabled: !state.isShuffleEnabled })),
      forward: async () => await get().playNext(),
      backward: async () => await get().playPrevious(),
      pause: () => {
        get().audioElement?.pause();
        set({ isPlaying: false });
      },
      togglePlay: () => {
        const state = get();
        const audio = state.audioElement;
        if (!audio) return;

        if (state.isPlaying) {
          state.pause();
          return;
        }

        // Нічого не завантажено — нема чого відтворювати
        if (!audio.src || !state.currentTrack) return;

        // Стан isPlaying оновлюють події 'play'/'pause' аудіоелемента
        void playAudioSafely(audio);
      },
      toggleRepeat: () => set((state) => ({ isRepeating: !state.isRepeating })),
      seek: (time: number) => {
        const { audioElement } = get();
        if (audioElement) audioElement.currentTime = time;
        set({ currentTime: time });
      },
      setVolume: (volume: number) => {
        const { audioElement } = get();
        if (audioElement) audioElement.volume = volume;
        set({ volume });
      },
      setCurrentTime: (time: number) => set({ currentTime: time }),
      setDuration: (duration: number) => set({ duration }),
      setIsPlaying: (playing: boolean) => set({ isPlaying: playing }),
      setIsInitialized: (initialized: boolean) => set({ isInitialized: initialized }),
      stop: () => {
        get().audioElement?.pause();
        set({ currentTrack: null, isPlaying: false, currentTime: 0 });
      },
      syncTrackLikeInContext: (trackId, isLiked) => set((state) => ({
        currentTrack: state.currentTrack?.id === trackId ? { ...state.currentTrack, isLiked } : state.currentTrack,
        currentPlaylist: state.currentPlaylist.map((t) => (t.id === trackId ? { ...t, isLiked } : t))
      })),
    }),
    {
      name: 'loca.audioState.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        currentTrack: state.currentTrack,
        currentPlaylist: state.currentPlaylist,
        currentIndex: state.currentIndex,
        isShuffleEnabled: state.isShuffleEnabled,
        isRepeating: state.isRepeating,
        volume: state.volume,
      }),
    }
  )
);

/**
 * Завантажує трек у глобальний аудіоелемент і запускає відтворення.
 * Якщо streamUrl відсутній або може бути протермінованим — бере свіже посилання з API.
 */
async function loadAndPlay(
  track: Track,
  playlist: Track[],
  index: number,
  options: { refresh: boolean },
): Promise<void> {
  const audio = useAudioStore.getState().audioElement;
  if (!audio || !track) return;

  let trackToPlay = track;
  if (options.refresh) {
    try {
      const fresh = await getTrack(track.id);
      trackToPlay = { ...track, ...fresh };
    } catch (err) {
      console.warn('Не вдалося оновити посилання на трек:', err);
    }
  }

  const streamUrl = trackToPlay.streamUrl;
  if (!streamUrl) {
    // Без посилання не відтворюємо, щоб не грав попередній трек під чужою назвою
    console.error('Трек не має посилання для відтворення:', trackToPlay.id);
    audio.pause();
    useAudioStore.setState({ isPlaying: false });
    return;
  }

  const updatedPlaylist = playlist.map((t, i) => (i === index ? trackToPlay : t));

  if (audio.src !== streamUrl) {
    audio.pause();
    audio.src = streamUrl;
    audio.currentTime = 0;
  }

  useAudioStore.setState({
    currentTrack: trackToPlay,
    currentPlaylist: updatedPlaylist,
    currentIndex: index,
    duration: trackToPlay.duration || 0,
    currentTime: audio.currentTime,
  });

  await playAudioSafely(audio);
}

async function playAudioSafely(audio: HTMLMediaElement): Promise<void> {
  try {
    await audio.play();
  } catch (err) {
    // AbortError виникає, коли src змінився під час завантаження — це нормально
    if (!(err instanceof DOMException && err.name === 'AbortError')) {
      console.error('Помилка відтворення:', err);
    }
    useAudioStore.setState({ isPlaying: !audio.paused });
  }
}