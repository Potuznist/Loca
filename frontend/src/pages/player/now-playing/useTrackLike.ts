import { useCallback, useEffect, useState } from 'react';
import { toggleTrackLike, type TrackResponseDto } from '@/services/tracks';
import { useAudioStore } from '@/stores/audioStore';

/** Лайк поточного треку: локальний стан, запит до API і синхронізація з чергою програвача. */
export function useTrackLike(track: TrackResponseDto | null, isAuthenticated: boolean) {
  const syncTrackLikeInContext = useAudioStore((state) => state.syncTrackLikeInContext);
  const [isLiked, setIsLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);

  useEffect(() => {
    setIsLiked(Boolean(track?.isLiked));
  }, [track?.id, track?.isLiked]);

  const toggleLike = useCallback(async () => {
    if (!track?.id || !isAuthenticated || likeBusy) return;
    setLikeBusy(true);
    try {
      const { isLiked: next } = await toggleTrackLike(track.id);
      setIsLiked(next);
      syncTrackLikeInContext(track.id, next);
    } catch (err) {
      console.error('toggle like failed', err);
    } finally {
      setLikeBusy(false);
    }
  }, [track?.id, isAuthenticated, likeBusy, syncTrackLikeInContext]);

  return { isAuthenticated, isLiked, likeBusy, toggleLike };
}

export type TrackLike = ReturnType<typeof useTrackLike>;
