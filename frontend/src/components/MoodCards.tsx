import { Link } from 'react-router';
import { ImageWithFallback } from './ImageWithFallback';
import { moods } from '@/pages/mood/moods';

interface MoodCardsProps {
  /** row — горизонтальна стрічка (Домівка), grid — сітка у дві колонки (Пошук) */
  variant: 'row' | 'grid';
}

/** Картки добірок за настроєм з посиланнями на /mood/:slug */
export function MoodCards({ variant }: Readonly<MoodCardsProps>) {
  const containerClass =
    variant === 'row' ? 'flex gap-3 overflow-x-auto scrollbar-hide pb-2' : 'grid grid-cols-2 gap-3';
  const cardSizeClass = variant === 'row' ? 'flex-shrink-0 w-36 h-24' : 'h-24';

  return (
    <div className={containerClass}>
      {Object.entries(moods).map(([slug, mood]) => (
        <Link
          key={slug}
          to={`/mood/${slug}`}
          className={`${cardSizeClass} relative rounded-2xl overflow-hidden border border-white/10 group`}
        >
          <ImageWithFallback
            src={mood.coverImage}
            alt={mood.name}
            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          <div
            className="absolute inset-0 opacity-80"
            style={{ background: `linear-gradient(135deg, ${mood.gradientFrom}, ${mood.gradientTo})` }}
          />
          <span className="relative block p-3 text-[15px] font-semibold text-white leading-tight">{mood.name}</span>
        </Link>
      ))}
    </div>
  );
}
