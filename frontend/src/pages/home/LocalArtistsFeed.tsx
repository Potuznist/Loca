import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Loader2, MapPin, Volume2, VolumeX } from 'lucide-react';
import { useAudioStore } from '@/stores/audioStore';
import CityPicker from '@/components/CityPicker';
import FeedSlide from './local-feed/FeedSlide';
import { useFeedLocation } from './local-feed/useFeedLocation';
import { useFeedPlayback } from './local-feed/useFeedPlayback';
import { useLocalFeed } from './local-feed/useLocalFeed';

export default function LocalArtistsFeed() {
  const { feed, loading, error, loadInitialFeed, loadMore, setCity, toggleLike } = useLocalFeed();
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);

  const pauseGlobalAudio = useAudioStore((state) => state.pause);

  useEffect(() => {
    pauseGlobalAudio();
  }, [pauseGlobalAudio]);

  // Нова стрічка (інше місто або повтор) починається з першого треку
  const reloadFeed = useCallback(async () => {
    if (await loadInitialFeed()) setActiveIndex(0);
  }, [loadInitialFeed]);

  useEffect(() => {
    void reloadFeed();
  }, [reloadFeed]);

  const { locationStatus, showCityPicker, setShowCityPicker, chooseCity } = useFeedLocation(setCity, reloadFeed);

  // Активний слайд — той, що видно щонайменше на 60%
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const indexAttr = entry.target.getAttribute('data-index');
            if (indexAttr != null) {
              setActiveIndex(Number(indexAttr));
            }
          }
        }
      },
      { root: container, threshold: [0.6] },
    );

    slideRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [feed.tracks]);

  // Догружаємо, коли до кінця лишилося кілька треків
  useEffect(() => {
    if (!feed.tracks.length) return;
    if (activeIndex >= feed.tracks.length - 3) {
      void loadMore();
    }
  }, [activeIndex, feed.tracks.length, loadMore]);

  const activeTrack = feed.tracks[activeIndex] ?? null;
  const { audioRef, isMuted, isPlaying, togglePlay: handleTogglePlay, toggleMute: handleToggleMute } = useFeedPlayback(activeTrack);

  const showEmptyState = !loading && !error && feed.tracks.length === 0;

  return (
    <div className="fixed inset-0 bg-black text-white">
      <audio ref={audioRef} preload="auto" playsInline />

      <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-12 pb-4 bg-gradient-to-b from-black/80 to-transparent">
        <Link aria-label="Назад" to="/home" className="p-2 rounded-full bg-white/10 backdrop-blur-md hover:bg-white/15 transition">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md">
          <MapPin className="w-4 h-4 text-purple-300" />
          <button
            type="button"
            onClick={() => setShowCityPicker(true)}
            className="text-xs font-medium text-white"
          >
            {feed.city ?? 'Оберіть місто'}
          </button>
        </div>
        <button
          type="button"
          onClick={handleToggleMute}
          className="p-2 rounded-full bg-white/10 backdrop-blur-md hover:bg-white/15 transition"
          aria-label={isMuted ? 'Увімкнути звук' : 'Вимкнути звук'}
        >
          {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </header>

      {loading ? (
        <div className="h-full flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-purple-300" />
        </div>
      ) : error ? (
        <div className="h-full flex flex-col items-center justify-center gap-4 px-6">
          <p className="text-sm text-gray-300 text-center">{error}</p>
          <button
            type="button"
            onClick={() => void reloadFeed()}
            className="px-4 py-2 rounded-full bg-purple-500 hover:bg-purple-400 text-sm font-semibold"
          >
            Повторити
          </button>
        </div>
      ) : showEmptyState ? (
        <div className="h-full flex flex-col items-center justify-center gap-4 px-6">
          <p className="text-sm text-gray-300 text-center">
            Поки немає треків{feed.city ? ` у місті ${feed.city}` : ''}. Спробуйте інше місто.
          </p>
          <CityPicker initialCity={feed.city ?? ''} onSubmit={chooseCity} submitLabel="Знайти артистів" />
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-full w-full overflow-y-auto snap-y snap-mandatory scroll-smooth"
          style={{ scrollSnapStop: 'always' }}
        >
          {feed.tracks.map((track, index) => (
            <FeedSlide
              key={track.id}
              registerRef={(node) => {
                slideRefs.current[index] = node;
              }}
              index={index}
              track={track}
              isActive={index === activeIndex}
              isPlaying={index === activeIndex && isPlaying}
              onToggleLike={() => void toggleLike(track.id)}
              onTogglePlay={handleTogglePlay}
            />
          ))}
          {feed.hasMore ? (
            <div className="h-32 flex items-center justify-center snap-start">
              <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
            </div>
          ) : null}
        </div>
      )}

      {showCityPicker ? (
        <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-sm flex items-center justify-center px-6">
          <div className="bg-[#1a1a1a] rounded-2xl p-6 w-full max-w-sm border border-white/10">
            <h3 className="text-lg font-semibold mb-4">Оберіть ваше місто</h3>
            <CityPicker
              initialCity={feed.city ?? ''}
              onSubmit={chooseCity}
              submitLabel="Зберегти"
            />
            <button
              type="button"
              onClick={() => setShowCityPicker(false)}
              className="w-full mt-4 text-xs text-gray-400 hover:text-gray-200"
            >
              Скасувати
            </button>
          </div>
        </div>
      ) : null}

      {locationStatus === 'requesting' ? (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 bg-white/10 backdrop-blur-md px-4 py-2 rounded-full text-xs">
          Визначаємо ваше місто…
        </div>
      ) : null}
    </div>
  );
}
