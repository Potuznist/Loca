import { ArrowLeft, Sparkles, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';

/** Маленька позначка «Скоро» для пунктів меню, за якими ще немає справжньої функції. */
export function ComingSoonBadge() {
  return (
    <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[11px] font-medium text-purple-300">
      Скоро
    </span>
  );
}

interface ComingSoonProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  /** Куди веде кнопка «Назад» */
  backTo: string;
}

/** Сторінка-заглушка для функції, яка ще в розробці: чесно кажемо «скоро» замість вигаданих даних. */
export default function ComingSoon({ title, description, icon: Icon = Sparkles, backTo }: Readonly<ComingSoonProps>) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-8">
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center gap-4">
          <Link
            to={backTo}
            aria-label="Назад"
            className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[24px] font-semibold text-white">{title}</h1>
        </div>
      </div>

      <div className="flex flex-col items-center px-6 pt-16 text-center">
        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-purple-600 to-pink-500 shadow-lg shadow-purple-500/30">
          <Icon className="h-10 w-10 text-white" />
        </div>
        <ComingSoonBadge />
        <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-gray-300">{description}</p>
        <Link
          to={backTo}
          className="mt-8 rounded-full bg-white/10 px-6 py-2.5 text-[14px] font-medium text-white hover:bg-white/15 transition-colors"
        >
          Повернутися
        </Link>
      </div>
    </div>
  );
}
