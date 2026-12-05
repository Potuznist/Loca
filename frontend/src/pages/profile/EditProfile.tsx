import { ArrowLeft, User as UserIcon, Save, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { getProfile, updateProfile } from '@/services/users';
import { ApiError } from '@/services/api';

export default function EditProfile() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getProfile()
      .then((profile) => {
        if (cancelled) return;
        setEmail(profile.email);
        setDisplayName(profile.username ?? '');
        setCity(profile.city ?? '');
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не вдалося завантажити профіль.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (displayName.trim().length > 50) {
      setError("Ім'я має містити не більше 50 символів.");
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile({
        email,
        username: displayName.trim(),
        city: city.trim() || null,
      });
      navigate('/profile');
    } catch (err) {
      // Помилка валідації (400) — показуємо конкретне поле, а не загальний заголовок
      const validationMessage = err instanceof ApiError ? Object.values(err.details.errors ?? {}).flat()[0] : undefined;
      setError(validationMessage ?? (err instanceof Error ? err.message : 'Не вдалося зберегти зміни.'));
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass =
    'w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-[15px] text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-8">
      {/* Top Bar */}
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center gap-4">
          <Link aria-label="Назад" to="/profile" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
            <ArrowLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[24px] font-semibold text-white">Редагування профілю</h1>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center mt-16">
          <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="px-4 mt-6 space-y-6">
          {/* Avatar */}
          <div className="flex flex-col items-center">
            <div className="w-32 h-32 rounded-full bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-xl shadow-purple-500/30 border-4 border-white/10">
              {displayName.trim() ? (
                <span className="text-[48px] font-semibold text-white">{displayName.trim().charAt(0).toUpperCase()}</span>
              ) : (
                <UserIcon className="w-16 h-16 text-white" />
              )}
            </div>
          </div>

          <div className="space-y-4">
            {/* Display Name */}
            <div>
              <label htmlFor="displayName" className="block text-[13px] text-gray-400 mb-2 ml-1">Ім'я для відображення</label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={inputClass}
                placeholder="Введіть ім'я"
                maxLength={50}
              />
            </div>

            {/* Email (Read-only) */}
            <div>
              <label htmlFor="email" className="block text-[13px] text-gray-400 mb-2 ml-1">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                readOnly
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-[15px] text-gray-500 cursor-not-allowed"
              />
              <p className="text-[11px] text-gray-500 mt-1 ml-1">Email не можна змінити</p>
            </div>

            {/* City */}
            <div>
              <label htmlFor="city" className="block text-[13px] text-gray-400 mb-2 ml-1">Місто</label>
              <input
                id="city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputClass}
                placeholder="Наприклад: Kyiv"
                maxLength={100}
              />
              <p className="text-[11px] text-gray-500 mt-1 ml-1">Використовується для стрічки місцевих артистів</p>
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 text-white font-semibold text-[15px] flex items-center justify-center gap-2 hover:from-purple-700 hover:to-purple-600 transition-all shadow-lg shadow-purple-500/30 disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Зберегти зміни
          </button>
        </form>
      )}
    </div>
  );
}
