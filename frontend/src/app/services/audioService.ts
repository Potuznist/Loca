import { useAudioStore } from '../stores/audioStore';
import { getTrack, getRandomTrack } from './tracks';

/**
 * Initialize global audio element and sync it with the audio store
 * Call this once in your App component
 */
export async function initializeAudioElement(): Promise<HTMLAudioElement> {
  // Check if element already exists
  let audio = document.getElementById('global-audio-player') as HTMLAudioElement;

  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'global-audio-player';
    document.body.appendChild(audio);
  }

  // Ensure audio element requests CORS-enabled resources so presigned MinIO URLs work.
  audio.crossOrigin = 'anonymous';

  // Set audio element in store
  useAudioStore.setState({ audioElement: audio });

  // Try to rehydrate persisted audio state from localStorage
  const STORAGE_KEY = 'loca.audioState.v1';
  let finalTrack = null;
  let persistedPlaylist = undefined;
  let persistedIndex = -1;
  let persistedShuffle = false;
  let persistedRepeat = false;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as any;
      // Zustand persist middleware nests the actual state in a "state" property
      const state = parsed.state || parsed;
      const persistedTrack = state.currentTrack as { id?: string } | null;
      persistedPlaylist = state.currentPlaylist as any[] | undefined;
      persistedIndex = typeof state.currentIndex === 'number' ? state.currentIndex : -1;
      persistedShuffle = !!state.isShuffleEnabled;
      persistedRepeat = !!state.isRepeating;

      if (persistedTrack && persistedTrack.id) {
        try {
          const fresh = await getTrack(persistedTrack.id);
          finalTrack = fresh;
        } catch (err) {
          console.warn('Failed to fetch persisted track, will try random:', err);
          finalTrack = null;
        }
      }
    } else {
    }
  } catch (e) {
    console.warn('Failed to rehydrate audio state:', e);
  }

  // If no track was found from persistence, fetch a random one
  if (!finalTrack) {
    try {
      const random = await getRandomTrack();
      finalTrack = random;
    } catch (err) {
      console.warn('Failed to fetch random track for fallback:', err);
    }
  }
  if (finalTrack && finalTrack.streamUrl) {
    audio.src = finalTrack.streamUrl;

    useAudioStore.setState({
      currentTrack: finalTrack,
      currentPlaylist: persistedPlaylist || (finalTrack ? [finalTrack] : []),
      currentIndex: persistedIndex >= 0 ? persistedIndex : 0,
      currentTime: 0,
      duration: finalTrack.duration || 0,
      isShuffleEnabled: persistedShuffle,
      isRepeating: persistedRepeat,
      isPlaying: false, // do not auto-play on load
    });
  } else {
    console.warn('[AudioService] Немає треку для відновлення відтворення.');
  }

  // Mark initialization complete so UI can render
  try {
    useAudioStore.setState({ isInitialized: true });
  } catch (e) {
    console.warn('Failed to mark audio initialized:', e);
  }

  // Set up event listeners for syncing state
  audio.addEventListener('timeupdate', () => {
    useAudioStore.setState({ currentTime: audio.currentTime });
  });

  audio.addEventListener('durationchange', () => {
    useAudioStore.setState({ duration: audio.duration });
  });

  audio.addEventListener('play', () => {
    useAudioStore.setState({ isPlaying: true });
  });

  audio.addEventListener('pause', () => {
    useAudioStore.setState({ isPlaying: false });
  });

  audio.addEventListener('ended', () => {
    const state = useAudioStore.getState();
    // If repeat is enabled, restart current track
    if (state.isRepeating) {
      try {
        audio.currentTime = 0;
        void audio.play();
        useAudioStore.setState({ isPlaying: true });
        return;
      } catch (err) {
        console.error('Failed to restart track on repeat:', err);
      }
    }

    // Інакше переходимо до наступного треку (playNext враховує shuffle)
    state.playNext().catch((error) => {
      console.error('Failed to advance to next track after completion:', error);
      useAudioStore.setState({ isPlaying: false });
    });
  });

  // Presigned-посилання могло протермінуватися: пробуємо один раз отримати свіже
  let lastRetriedTrackId: string | null = null;
  audio.addEventListener('error', async () => {
    const { currentTrack } = useAudioStore.getState();
    useAudioStore.setState({ isPlaying: false });

    if (!currentTrack || lastRetriedTrackId === currentTrack.id) {
      console.error('Помилка відтворення аудіо:', audio.error);
      return;
    }

    lastRetriedTrackId = currentTrack.id;
    try {
      const fresh = await getTrack(currentTrack.id);
      if (fresh.streamUrl) {
        const resumeAt = audio.currentTime;
        audio.src = fresh.streamUrl;
        audio.currentTime = resumeAt;
        useAudioStore.setState({ currentTrack: { ...currentTrack, ...fresh } });
      }
    } catch (err) {
      console.error('Не вдалося оновити посилання на трек:', err);
    }
  });

  audio.addEventListener('playing', () => {
    lastRetriedTrackId = null;
  });

  return audio;
}

export function getAudioElement(): HTMLAudioElement | null {
  return useAudioStore.getState().audioElement;
}

export function cleanupAudioElement(): void {
  const audio = document.getElementById('global-audio-player') as HTMLAudioElement;
  if (audio) {
    audio.pause();
    audio.src = '';
    audio.remove();
  }
  useAudioStore.setState({ audioElement: null });
}
