import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from './context/AuthContext';

export default function NotFound() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] flex flex-col items-center justify-center px-6 text-center">
      <div className="w-20 h-20 rounded-full bg-purple-600/20 border border-purple-500/30 flex items-center justify-center mb-6">
        <Compass className="w-9 h-9 text-purple-300" />
      </div>
      <p className="text-[48px] font-bold text-white leading-none mb-2">404</p>
      <h1 className="text-[18px] font-semibold text-white mb-2">Сторінку не знайдено</h1>
      <p className="text-[14px] text-gray-400 mb-8 max-w-xs">
        Можливо, посилання застаріло або сторінку перенесли.
      </p>
      <Link
        to={isAuthenticated ? '/home' : '/login'}
        className="px-6 py-3 rounded-full bg-gradient-to-r from-purple-600 to-purple-500 text-white font-medium text-[14px] shadow-lg shadow-purple-500/30"
      >
        {isAuthenticated ? 'На головну' : 'Увійти'}
      </Link>
    </div>
  );
}
