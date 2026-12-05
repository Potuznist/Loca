import { Play } from 'lucide-react';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import type { TrackResponseDto } from '@/services/tracks';

interface NewTracksSectionProps {
  tracks: TrackResponseDto[];
  error: string | null;
  onPlay: (track: TrackResponseDto) => void;
}

/** П'ять найновіших треків. */
export default function NewTracksSection({ tracks: nearbyTracks, error, onPlay }: Readonly<NewTracksSectionProps>) {
  return (
    <div>
      <h3 className="text-[20px] font-semibold text-white mb-4">Нові треки</h3>
      {error ? <p className="text-[14px] text-red-400">{error}</p> : null}
      {nearbyTracks.length === 0 ? (
        <p className="text-[14px] text-gray-400">Немає доступних треків</p>
      ) : (
        <div className="space-y-3">
          {nearbyTracks.slice(0, 5).map((track) => (
            <div key={track.id} className="flex items-center gap-4 p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors group">
              <div className="w-12 h-12 rounded-lg overflow-hidden bg-white/10 flex-shrink-0">
                <ImageWithFallback
                  src={track.coverImageUrl || ''}
                  alt={track.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] text-white font-medium truncate">{track.title}</p>
                <p className="text-[12px] text-gray-400 truncate">{track.artistName}</p>
              </div>
              <button
                type="button"
                onClick={() => onPlay(track)}
                aria-label={`Відтворити ${track.title}`}
                className="w-10 h-10 rounded-full bg-purple-600 hover:bg-purple-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg flex-shrink-0"
              >
                <Play className="w-5 h-5 text-white fill-white" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
