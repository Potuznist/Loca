import { useEffect, useRef, useState } from 'react';
import type { TrackResponseDto } from '@/services/tracks';
import { useAudioStore } from '@/stores/audioStore';

/** Окремий аудіоелемент стрічки: автозапуск активного треку, пауза і звук. */
export function useFeedPlayback(activeTrack: TrackResponseDto | null) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isMuted, setIsMuted] = useState(true);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const [isPlaying, setIsPlaying] = useState(false);

  // Перемикання звуку не повинно перезапускати трек — окремий ефект лише для muted
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;

    const newSrc = activeTrack.streamUrl;
    if (!newSrc) {
      // Не встановлюємо src="" — це спричиняє помилку завантаження
      audio.pause();
      setIsPlaying(false);
      return;
    }

    // Глобальний програвач не повинен грати одночасно зі стрічкою
    useAudioStore.getState().pause();

    if (audio.src !== newSrc) {
      audio.src = newSrc;
    }
    audio.muted = isMutedRef.current;
    audio.currentTime = 0;
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          console.warn('Feed autoplay blocked', err);
        }
        setIsPlaying(false);
      });

    return () => {
      audio.pause();
    };
  }, [activeTrack]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  return { audioRef, isMuted, isPlaying, togglePlay, toggleMute };
}
