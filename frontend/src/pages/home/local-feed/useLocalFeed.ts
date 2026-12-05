import { useCallback, useRef, useState } from 'react';
import { getFeed, toggleTrackLike, type TrackResponseDto } from '@/services/tracks';
import { useAudioStore } from '@/stores/audioStore';

const PAGE_SIZE = 10;

export type FeedState = {
  tracks: TrackResponseDto[];
  hasMore: boolean;
  city: string | null;
  skip: number;
};

const emptyFeed: FeedState = { tracks: [], hasMore: false, city: null, skip: 0 };

/** Стрічка треків міста користувача: перша сторінка, догрузка і лайки. */
export function useLocalFeed() {
  const [feed, setFeed] = useState<FeedState>(emptyFeed);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadingMoreRef = useRef(false);
  // Актуальний стан для loadMore без перестворення колбеку
  const feedRef = useRef(emptyFeed);
  const syncGlobalLike = useAudioStore((state) => state.syncTrackLikeInContext);

  const loadInitialFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getFeed({ limit: PAGE_SIZE, skip: 0 });
      const newFeed: FeedState = {
        tracks: response.tracks,
        hasMore: response.hasMore,
        city: response.city,
        skip: response.tracks.length,
      };
      feedRef.current = newFeed;
      setFeed(newFeed);
      return true;
    } catch (err) {
      console.error('Failed to load feed', err);
      setError('Не вдалося завантажити стрічку');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current) return;
    const { hasMore, skip, city } = feedRef.current;
    if (!hasMore) return;
    loadingMoreRef.current = true;
    try {
      const response = await getFeed({ limit: PAGE_SIZE, skip });
      setFeed((prev) => {
        const newFeed: FeedState = {
          tracks: [...prev.tracks, ...response.tracks],
          hasMore: response.hasMore,
          city: response.city ?? city,
          skip: skip + response.tracks.length,
        };
        feedRef.current = newFeed;
        return newFeed;
      });
    } catch (err) {
      console.error('Failed to load more feed', err);
    } finally {
      loadingMoreRef.current = false;
    }
  }, []);

  const setCity = useCallback((city: string | null) => {
    setFeed((prev) => ({ ...prev, city: city ?? prev.city }));
  }, []);

  const setTrackLiked = (trackId: string, isLiked: boolean) => {
    setFeed((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, isLiked } : t)),
    }));
  };

  // Оптимістичний лайк: одразу змінюємо, після відповіді беремо значення сервера, при помилці відкочуємо
  const toggleLike = async (trackId: string) => {
    const previous = feed.tracks.find((t) => t.id === trackId)?.isLiked ?? false;
    setTrackLiked(trackId, !previous);
    try {
      const response = await toggleTrackLike(trackId);
      setTrackLiked(trackId, response.isLiked);
      syncGlobalLike(trackId, response.isLiked);
    } catch {
      setTrackLiked(trackId, previous);
    }
  };

  return { feed, loading, error, loadInitialFeed, loadMore, setCity, toggleLike };
}
