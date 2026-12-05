import { Link } from 'react-router';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import type { MemoryCarouselItemDto } from '@/services/memories';

interface MemoriesSectionProps {
  items: MemoryCarouselItemDto[];
  onPlay: (trackId: string) => void;
}

/** Карусель спогадів слухачів. */
export default function MemoriesSection({ items: carouselItems, onPlay }: Readonly<MemoriesSectionProps>) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[20px] font-semibold text-white">Спогади слухачів</h3>
      </div>
      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {carouselItems.map((item) => (
          <button
            type="button"
            key={item.trackId}
            onClick={() => onPlay(item.trackId)}
            className="flex-shrink-0 w-72 rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur-sm hover:bg-white/10 transition-colors cursor-pointer text-left"
          >
            <div className="flex gap-3 mb-3">
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/10 flex-shrink-0">
                <ImageWithFallback src={item.coverImageUrl || ''} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-white truncate">{item.title}</p>
                <p className="text-[12px] text-gray-400 truncate">{item.artistName}</p>
                {item.username ? (
                  <p className="text-[11px] text-gray-500 truncate">{item.username}</p>
                ) : null}
              </div>
            </div>
            <p className="text-[13px] text-gray-300 leading-relaxed line-clamp-2">{item.memoryContent}</p>
          </button>
        ))}
      </div>
      <Link
        to="/memories"
        className="mt-3 inline-block px-4 py-2 rounded-full bg-white/5 border border-white/10 text-[13px] text-purple-400 hover:bg-white/10 transition-colors"
      >
        Читати ще історії
      </Link>
    </div>
  );
}
