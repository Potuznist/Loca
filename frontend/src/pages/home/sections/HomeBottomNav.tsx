import { Home as HomeIcon, Library, Search, User } from 'lucide-react';
import { Link } from 'react-router';

/** Нижня навігація головної сторінки. */
export default function HomeBottomNav() {
  return (
    <div className="fixed bottom-0 left-0 right-0 h-20 bg-[#0a0a0a]/95 backdrop-blur-xl border-t border-white/10">
      <div className="flex items-center justify-around h-full px-6">
        <button type="button" className="flex flex-col items-center gap-1 text-purple-400">
          <HomeIcon className="w-6 h-6" />
          <span className="text-[11px] font-medium">Домівка</span>
        </button>
        <Link to="/search" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
          <Search className="w-6 h-6" />
          <span className="text-[11px]">Пошук</span>
        </Link>
        <Link to="/library" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
          <Library className="w-6 h-6" />
          <span className="text-[11px]">Бібліотека</span>
        </Link>
        <Link to="/profile" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
          <User className="w-6 h-6" />
          <span className="text-[11px]">Профіль</span>
        </Link>
      </div>
    </div>
  );
}
