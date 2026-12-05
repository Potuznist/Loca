import { Sparkles } from 'lucide-react';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import type { TrackResponseDto } from '@/services/tracks';

interface LegendsSectionProps {
  legends: TrackResponseDto[];
  onSelect: (track: TrackResponseDto) => void;
}

/** Легенди пісень від авторів. */
export default function LegendsSection({ legends, onSelect }: Readonly<LegendsSectionProps>) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[20px] font-semibold text-white">Легенди пісень</h3>
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {legends.map((track) => (
          <button
            type="button"
            key={track.id}
            onClick={() => onSelect(track)}
            className="flex-shrink-0 w-72 rounded-2xl bg-gradient-to-br from-amber-900/20 to-orange-900/20 border border-amber-500/20 p-4 backdrop-blur-sm hover:from-amber-900/30 hover:to-orange-900/30 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-start gap-3 mb-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/10 flex-shrink-0">
                <ImageWithFallback
                  src={track.coverImageUrl || ''}
                  alt={track.artistName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span className="text-[11px] text-amber-400 font-medium uppercase tracking-wide">Легенда від автора</span>
                </div>
                <p className="text-[15px] font-medium text-white truncate">{track.title}</p>
                <p className="text-[13px] text-gray-400 truncate">{track.artistName}</p>
              </div>
            </div>
            <p className="text-[13px] text-gray-300 leading-relaxed line-clamp-2">
              {track.legend}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
