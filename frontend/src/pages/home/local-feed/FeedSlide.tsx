import { Heart, MapPin, Pause, Play } from 'lucide-react';
import type { TrackResponseDto } from '@/services/tracks';

interface FeedSlideProps {
  index: number;
  track: TrackResponseDto;
  isActive: boolean;
  isPlaying: boolean;
  onToggleLike: () => void;
  onTogglePlay: () => void;
  registerRef: (node: HTMLDivElement | null) => void;
}

export default function FeedSlide({
  index,
  track,
  isActive,
  isPlaying,
  onToggleLike,
  onTogglePlay,
  registerRef,
}: Readonly<FeedSlideProps>) {
  const cover = track.coverImageUrl ?? '';
  return (
    <div
      ref={registerRef}
      data-index={index}
      className="relative w-full snap-start"
      style={{ height: '100dvh' }}
    >
      <div
        className="absolute inset-0 bg-center bg-cover scale-110 blur-2xl opacity-60"
        style={{ backgroundImage: cover ? `url(${cover})` : undefined, backgroundColor: '#1a1033' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80" />

      <div className="relative h-full flex flex-col items-center justify-center px-6">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isActive && isPlaying ? `Пауза: ${track.title}` : `Відтворити ${track.title}`}
          className="relative aspect-square w-64 max-w-[70%] rounded-3xl overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-white/10"
        >
          {cover ? (
            <img src={cover} alt={track.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-purple-600 to-pink-500" />
          )}
          {!isPlaying && isActive ? (
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
              <Play className="w-16 h-16 text-white drop-shadow-lg" />
            </div>
          ) : null}
        </button>

        <div className="mt-8 text-center max-w-xs">
          <h2 className="text-2xl font-bold leading-tight">{track.title}</h2>
          <p className="text-base text-gray-200 mt-1">{track.artistName}</p>
          {track.locationName ? (
            <p className="inline-flex items-center gap-1 mt-3 text-xs text-purple-200/80">
              <MapPin className="w-3 h-3" /> {track.locationName}
            </p>
          ) : null}
        </div>
      </div>

      <div className="absolute right-4 bottom-32 flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={onToggleLike}
          className="flex flex-col items-center text-white"
          aria-label={track.isLiked ? 'Видалити з улюблених' : 'Додати до улюблених'}
        >
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center backdrop-blur-md transition ${
              track.isLiked ? 'bg-pink-500/90' : 'bg-white/15 hover:bg-white/25'
            }`}
          >
            <Heart className={`w-6 h-6 ${track.isLiked ? 'fill-white' : ''}`} />
          </span>
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md flex items-center justify-center"
          aria-label={isPlaying ? 'Пауза' : 'Грати'}
        >
          {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
        </button>
      </div>
    </div>
  );
}
