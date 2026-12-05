import { ChevronRight, Map } from 'lucide-react';
import { Link } from 'react-router';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import type { TrackResponseDto } from '@/services/tracks';

interface NearbyTracksSectionProps {
  tracks: TrackResponseDto[];
  onPlay: (track: TrackResponseDto) => void;
}

/** Горизонтальна стрічка треків поруч з посиланнями на карту й усі новинки. */
export default function NearbyTracksSection({ tracks: nearbyTracks, onPlay }: Readonly<NearbyTracksSectionProps>) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[20px] font-semibold text-white">Музика поруч</h3>
        <div className="flex items-center gap-3">
          <Link
            to="/artists-map"
            className="flex items-center gap-1 text-[13px] text-purple-400 hover:text-purple-300 transition-colors"
          >
            <Map className="w-3.5 h-3.5" />
            Карта
          </Link>
          <Link
            to="/local-news"
            className="flex items-center gap-1 text-[13px] text-purple-400 hover:text-purple-300 transition-colors"
          >
            Усі
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {nearbyTracks.length > 0 ? (
          nearbyTracks.map((track) => (
            <button
              type="button"
              key={track.id}
              onClick={() => onPlay(track)}
              className="flex-shrink-0 w-32 text-left"
            >
              <div className="w-32 h-32 rounded-2xl overflow-hidden bg-white/5 mb-2 border border-white/10 group cursor-pointer">
                <ImageWithFallback
                  src={track.coverImageUrl || ''}
                  alt={track.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <p className="text-[13px] text-white font-medium truncate">{track.title}</p>
              <p className="text-[11px] text-gray-500">{track.artistName}</p>
            </button>
          ))
        ) : (
          <p className="text-gray-500 text-[13px] px-4">Немає треків поруч</p>
        )}
      </div>
    </div>
  );
}
