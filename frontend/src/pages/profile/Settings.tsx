import { ChevronLeft, ChevronRight, User as UserIcon, Music, Bell, Lock, Globe, Play, Trash2, LogOut, Smartphone } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ComingSoonBadge } from '@/components/ComingSoon';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import AuthActions from '@/components/AuthActions';
import { useAuth } from '@/context/AuthContext';
import { getProfile, type UserProfileDto } from '@/services/users';

type SettingItem = {
  id: number;
  icon: LucideIcon;
  label: string;
  subtitle?: string;
  hasChevron?: boolean;
  /** Функція ще в розробці — показуємо бейдж «Скоро» */
  comingSoon?: boolean;
  linkTo?: string;
  action?: () => void;
};

export default function Settings() {
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const { user: authUser, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    getProfile()
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((err) => console.warn('Не вдалося завантажити профіль:', err));
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  // Дані користувача з API
  const email = profile?.email ?? authUser?.email ?? '';
  const user = {
    name: profile?.username || email.split('@')[0] || 'Користувач',
    email,
  };

  // Settings sections
  const accountSettings = [
    { id: 1, icon: UserIcon, label: 'Редагувати профіль', subtitle: 'Змінити фото, ім\'я та біо', hasChevron: true, linkTo: '/edit-profile' },
    { id: 2, icon: Lock, label: 'Змінити пароль', hasChevron: true, linkTo: '/change-password' },
    { id: 3, icon: Smartphone, label: 'Підключені пристрої', hasChevron: true, comingSoon: true, linkTo: '/connected-devices' },
  ];

  // Налаштування, яких програвач ще не підтримує, — показуємо «Скоро» замість перемикачів без ефекту
  const playbackSettings: SettingItem[] = [
    { id: 1, icon: Play, label: 'Автовідтворення', subtitle: 'Схожі треки після завершення', comingSoon: true },
    { id: 2, icon: Music, label: 'Плавні переходи', subtitle: 'Crossfade між треками', comingSoon: true },
  ];

  const notificationSettings = [
    { id: 1, icon: Bell, label: 'Push-сповіщення', subtitle: 'Нові треки та рекомендації', comingSoon: true },
    { id: 2, icon: Bell, label: 'Email-розсилка', subtitle: 'Новини та оновлення', comingSoon: true },
    { id: 3, icon: Bell, label: 'Переглянути сповіщення', hasChevron: true, comingSoon: true, linkTo: '/notifications' },
  ];

  const privacySettings: SettingItem[] = [
    { id: 1, icon: Lock, label: 'Приватний режим', subtitle: 'Історія не зберігається', comingSoon: true },
    { id: 2, icon: Lock, label: 'Хто бачить мої плейлисти', comingSoon: true },
    { id: 3, icon: Lock, label: 'Хто бачить мої спогади', comingSoon: true },
  ];

  const otherSettings = [
    { id: 1, icon: Globe, label: 'Мова', subtitle: 'Українська', hasChevron: true, comingSoon: true, linkTo: '/languages' },
    { id: 2, icon: Trash2, label: 'Очистити кеш', subtitle: 'Збережені обкладинки та аудіо', comingSoon: true },
    { id: 3, icon: LogOut, label: 'Вийти з акаунта', hasChevron: true, action: handleLogout },
  ];

  const renderSettingItem = (item: SettingItem) => {
    // Функції ще немає і переходити нікуди — неактивний рядок з бейджем, без кнопки
    if (item.comingSoon && !item.linkTo) {
      return (
        <div
          key={item.id}
          aria-disabled="true"
          className="w-full flex items-center px-4 py-4 border-b border-white/10 last:border-b-0 text-left opacity-70"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <item.icon className="w-5 h-5 text-gray-500 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="flex items-center gap-2 text-[15px] text-white/80">
                {item.label}
                <ComingSoonBadge />
              </p>
              {item.subtitle && <p className="text-[12px] text-gray-500 mt-0.5">{item.subtitle}</p>}
            </div>
          </div>
        </div>
      );
    }

    const content = (
      <button
        onClick={item.action}
        className="w-full flex items-center justify-between px-4 py-4 hover:bg-white/5 transition-colors border-b border-white/10 last:border-b-0"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <item.icon className="w-5 h-5 text-gray-400 flex-shrink-0" />
          <div className="flex-1 min-w-0 text-left">
            <p className="flex items-center gap-2 text-[15px] text-white">
              {item.label}
              {item.comingSoon ? <ComingSoonBadge /> : null}
            </p>
            {item.subtitle && (
              <p className="text-[12px] text-gray-400 mt-0.5">{item.subtitle}</p>
            )}
          </div>
        </div>
        {item.hasChevron && <ChevronRight className="w-5 h-5 text-gray-500 flex-shrink-0" />}
      </button>
    );

    if (item.linkTo) {
      return (
        <Link to={item.linkTo} key={item.id}>
          {content}
        </Link>
      );
    }

    return <div key={item.id}>{content}</div>;
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-24">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <Link aria-label="Назад" to="/profile" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
            <ChevronLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[20px] font-semibold text-white">Налаштування</h1>
          <AuthActions compact />
        </div>
      </div>

      {/* Content */}
      <div className="px-4 mt-4 space-y-6">
        {/* User Account Section */}
        <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
          <div className="w-full flex items-center gap-4 p-4">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-purple-500 to-purple-600 flex-shrink-0 border-2 border-white/10">
              <div className="w-full h-full flex items-center justify-center text-[24px] font-semibold text-white">
                {user.name.charAt(0).toUpperCase()}
              </div>
            </div>
            <div className="flex-1 min-w-0 text-left">
              <h2 className="text-[18px] font-semibold text-white mb-0.5">{user.name}</h2>
              <p className="text-[13px] text-gray-400 truncate">{user.email}</p>
            </div>
          </div>
        </div>

        {/* Account Settings */}
        <div>
          <h3 className="text-[13px] font-medium text-gray-400 uppercase tracking-wide px-2 mb-3">
            Акаунт
          </h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {accountSettings.map(renderSettingItem)}
          </div>
        </div>

        {/* Playback Settings */}
        <div>
          <h3 className="text-[13px] font-medium text-gray-400 uppercase tracking-wide px-2 mb-3">
            Відтворення
          </h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {playbackSettings.map(renderSettingItem)}
          </div>
        </div>

        {/* Notification Settings */}
        <div>
          <h3 className="text-[13px] font-medium text-gray-400 uppercase tracking-wide px-2 mb-3">
            Сповіщення
          </h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {notificationSettings.map(renderSettingItem)}
          </div>
        </div>

        {/* Privacy Settings */}
        <div>
          <h3 className="text-[13px] font-medium text-gray-400 uppercase tracking-wide px-2 mb-3">
            Приватність
          </h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {privacySettings.map(renderSettingItem)}
          </div>
        </div>

        {/* Other Settings */}
        <div>
          <h3 className="text-[13px] font-medium text-gray-400 uppercase tracking-wide px-2 mb-3">
            Інше
          </h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {otherSettings.map(renderSettingItem)}
          </div>
        </div>

        {/* App Version Footer */}
        <div className="text-center py-6">
          <p className="text-[12px] text-gray-500 mb-1">Loca Music</p>
          <p className="text-[11px] text-gray-600">Версія {__APP_VERSION__}</p>
          <p className="text-[11px] text-gray-600 mt-2">© 2026 Loca. Усі права захищено.</p>
        </div>
      </div>

      {/* Bottom spacing */}
      <div className="h-8"></div>

    </div>
  );
}