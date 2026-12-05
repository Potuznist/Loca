import { ChevronRight, Flame, Play } from 'lucide-react';
import { Link } from 'react-router';

/** Банер локальних новинок і вхід у стрічку місцевих артистів. */
interface HomeHeroProps {
  /** Місто користувача з профілю; null — ще не обране */
  city: string | null;
}

export default function HomeHero({ city }: Readonly<HomeHeroProps>) {
  return (
    <>
      <div className="relative h-[200px] rounded-3xl overflow-hidden bg-gradient-to-br from-purple-900/40 via-purple-800/30 to-purple-950/40 border border-purple-500/20">
        <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1646480512847-64d58ff2b0aa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx1a3JhaW5pYW4lMjBiYW5kJTIwY29uY2VydHxlbnwxfHx8fDE3NzQ5NjUxOTB8MA&ixlib=rb-4.1.0&q=80&w=1080')] bg-cover bg-center opacity-20" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
        <div className="relative h-full flex flex-col justify-end p-6">
          <h3 className="text-[24px] font-semibold text-white mb-2">Локальні новинки</h3>
          <p className="text-[13px] text-gray-300 mb-4">{city ? `Нові треки від артистів міста ${city}` : 'Нові треки від місцевих артистів'}</p>
          <Link to="/local-news">
            <button type="button" className="w-32 h-10 rounded-full bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 flex items-center justify-center gap-2 shadow-lg shadow-purple-500/30 transition-all duration-200 hover:scale-[1.05]">
              <Play className="w-4 h-4 text-white fill-white" />
              <span className="text-[14px] font-medium text-white">Слухати</span>
            </button>
          </Link>
        </div>
      </div>

      <Link
        to="/feed"
        className="relative flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-pink-600/30 via-purple-700/30 to-purple-900/30 border border-pink-400/20 hover:border-pink-400/40 transition-colors"
      >
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center flex-shrink-0">
          <Flame className="w-6 h-6 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold text-white">Стрічка місцевих артистів</p>
          <p className="text-[12px] text-gray-300">Свайпай угору — як у TikTok</p>
        </div>
        <ChevronRight className="w-5 h-5 text-gray-300" />
      </Link>
    </>
  );
}
