import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { getTrackById } from '../services/tracks';
import { useAudioStore } from '../stores/audioStore';
import type { Track } from '../types';

/**
 * Завантажує трек за id (зі свіжим streamUrl), запускає його у глобальному програвачі
 * та переходить на екран "Зараз грає".
 */
export function usePlayTrackById() {
  const navigate = useNavigate();
  const setContextQueue = useAudioStore((s) => s.setContextQueue);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const playTrack = useCallback(
    async (trackId: string, queue?: Track[]) => {
      setLoadingId(trackId);
      try {
        const fresh = await getTrackById(trackId);
        const tracks = queue && queue.length > 0 ? queue.map((t) => (t.id === trackId ? fresh : t)) : [fresh];
        const index = Math.max(0, tracks.findIndex((t) => t.id === trackId));
        await setContextQueue(tracks, index);
        navigate('/now-playing');
      } catch (err) {
        console.error('Не вдалося відтворити трек:', err);
      } finally {
        setLoadingId(null);
      }
    },
    [navigate, setContextQueue],
  );

  return { playTrack, loadingId };
}
