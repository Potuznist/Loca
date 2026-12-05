import { ArrowLeft, Heart, Loader2 } from 'lucide-react';
import { Link } from 'react-router';
import { useEffect, useState } from 'react';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import { getMyMemories, type MemoryCarouselItemDto } from '@/services/memories';
import { usePlayTrackById } from '@/hooks/usePlayTrackById';

function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('uk-UA');
}

export default function MyMemories() {
  const [memories, setMemories] = useState<MemoryCarouselItemDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { playTrack, loadingId } = usePlayTrackById();

  useEffect(() => {
    let cancelled = false;
    getMyMemories()
      .then((items) => !cancelled && setMemories(items ?? []))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Не вдалося завантажити спогади.'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-8">
      {/* Top Bar */}
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center gap-4">
          <Link aria-label="Назад" to="/profile" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
            <ArrowLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[24px] font-semibold text-white">Мої спогади</h1>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 mt-4 space-y-4">
        {isLoading && (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
          </div>
        )}

        {!isLoading && error && (
          <div className="px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">{error}</div>
        )}

        {!isLoading && !error && memories.length === 0 && (
          <p className="text-center text-[14px] text-gray-400 py-12">
            Ви ще не залишили жодного спогаду. Увімкніть трек і поділіться своєю історією!
          </p>
        )}

        {memories.map((memory) => (
          <button
            type="button"
            key={memory.memoryId}
            onClick={() => void playTrack(memory.trackId)}
            disabled={loadingId === memory.trackId}
            className="block w-full text-left rounded-2xl bg-gradient-to-br from-purple-900/20 to-purple-950/20 border border-purple-500/20 p-4 backdrop-blur-sm hover:from-purple-900/30 hover:to-purple-950/30 transition-all duration-200 disabled:opacity-60"
          >
            <div className="flex gap-3 mb-3">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/10 flex-shrink-0">
                <ImageWithFallback src={memory.coverImageUrl ?? ''} alt={memory.title} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-medium text-white mb-1 truncate">{memory.title}</p>
                <p className="text-[12px] text-gray-400 mb-1 truncate">{memory.artistName}</p>
                <p className="text-[11px] text-purple-400">{formatDate(memory.createdAt)}</p>
              </div>
              {loadingId === memory.trackId ? (
                <Loader2 className="w-5 h-5 text-purple-400 flex-shrink-0 animate-spin" />
              ) : (
                <Heart className="w-5 h-5 text-purple-400 flex-shrink-0 fill-purple-400" />
              )}
            </div>
            <p className="text-[13px] text-gray-300 leading-relaxed">{memory.memoryContent}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
