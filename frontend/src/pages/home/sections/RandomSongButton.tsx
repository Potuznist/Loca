import { Shuffle } from 'lucide-react';

/** Кнопка «Рандомна пісня». */
export default function RandomSongButton({ onPlay }: Readonly<{ onPlay: () => void }>) {
  return (
    <div className="flex flex-col items-center py-4">
      <button
        type="button"
        onClick={onPlay}
        className="w-full h-14 rounded-full bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 flex items-center justify-center gap-3 shadow-xl shadow-purple-500/30 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] mb-2"
      >
        <Shuffle className="w-5 h-5 text-white" />
        <span className="text-[16px] font-medium text-white">Рандомна пісня</span>
      </button>
      <p className="text-[12px] text-gray-500">Запусти щось випадкове</p>
    </div>
  );
}
