import { Home as HomeIcon, Search, Library, User as UserIcon, Settings, ChevronRight, Music, Heart, LogOut, Bell, Globe, Edit, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ComingSoonBadge } from '@/components/ComingSoon';
import PlaylistCover from '@/components/PlaylistCover';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import AuthActions from '@/components/AuthActions';
import { useAuth } from '@/context/AuthContext';
import { useEffect, useState } from 'react';
import { getProfile, type UserProfileDto } from '@/services/users';
import { getPlaylists, type PlaylistResponseDto } from '@/services/playlists';
import { getMyMemories, type MemoryCarouselItemDto } from '@/services/memories';
import { usePlayTrackById } from '@/hooks/usePlayTrackById';

export default function Profile() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { playTrack } = usePlayTrackById();
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistResponseDto[]>([]);
  const [memories, setMemories] = useState<MemoryCarouselItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    // Окремі запити не блокують один одного: помилка в одному не ламає всю сторінку
    Promise.allSettled([getProfile(), getPlaylists(), getMyMemories()])
      .then(([profileRes, playlistsRes, memoriesRes]) => {
        if (cancelled) return;
        if (profileRes.status === 'fulfilled') setProfile(profileRes.value);
        else console.error(profileRes.reason);
        if (playlistsRes.status === 'fulfilled') setPlaylists(playlistsRes.value);
        if (memoriesRes.status === 'fulfilled') setMemories(memoriesRes.value ?? []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const displayName = profile?.username || profile?.email || 'Користувач';
  const myPlaylists = playlists.slice(0, 3);
  const myMemories = memories.slice(0, 2);

  // Settings menu items
  const settingsItems = [
    { id: 0, icon: Upload, label: 'Мої треки', color: 'text-purple-400', path: '/my-tracks' },
    { id: 1, icon: Edit, label: 'Редагувати профіль', color: 'text-purple-400', path: '/edit-profile' },
    { id: 2, icon: Globe, label: 'Мова', color: 'text-gray-400', path: '/languages', comingSoon: true },
    { id: 3, icon: Bell, label: 'Сповіщення', color: 'text-gray-400', path: '/notifications', comingSoon: true },
    { id: 4, icon: LogOut, label: 'Вийти з акаунта', color: 'text-red-400', onClick: handleLogout },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-24">
      {/* Top Bar */}
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[24px] font-semibold text-white">Профіль</h1>
          <div className="flex items-center gap-2">
            <Link to="/settings" aria-label="Налаштування" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
              <Settings className="w-5 h-5 text-gray-400" />
            </Link>
            <AuthActions compact />
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 space-y-6 mt-4">

        {/* Profile Header */}
        <div className="flex flex-col items-center text-center">
          <div className="w-28 h-28 rounded-full bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center shadow-xl shadow-purple-500/30 mb-4 border-4 border-white/10 overflow-hidden">
            <span className="text-[44px] font-semibold text-white">{displayName.charAt(0).toUpperCase()}</span>
          </div>
          <h2 className="text-[24px] font-semibold text-white mb-1 break-all">{displayName}</h2>
          {profile?.username ? <p className="text-[13px] text-gray-500 mb-1">{profile.email}</p> : null}
          {profile?.city ? <p className="text-[13px] text-gray-400 mb-2">{profile.city}</p> : null}
        </div>

        {/* Stats Row */}
        <div className="flex items-center justify-center gap-8 py-4">
          <div className="text-center">
            <p className="text-[20px] font-semibold text-white mb-1">{playlists.length}</p>
            <p className="text-[12px] text-gray-400">Плейлисти</p>
          </div>
          <div className="w-px h-10 bg-white/10"></div>
          <div className="text-center">
            <p className="text-[20px] font-semibold text-white mb-1">{profile?.likedTracksCount ?? 0}</p>
            <p className="text-[12px] text-gray-400">Вподобані</p>
          </div>
          <div className="w-px h-10 bg-white/10"></div>
          <div className="text-center">
            <p className="text-[20px] font-semibold text-white mb-1">{memories.length}</p>
            <p className="text-[12px] text-gray-400">Спогади</p>
          </div>
        </div>

        {/* My Playlists Section */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[18px] font-semibold text-white">Мої плейлисти</h3>
            <Link to="/library/playlists" className="flex items-center gap-1 text-[13px] text-purple-400 hover:text-purple-300 transition-colors">
              Переглянути всі
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="space-y-3">
            {myPlaylists.length === 0 && (
              <p className="text-[13px] text-gray-500">У вас ще немає плейлистів.</p>
            )}
            {myPlaylists.map((playlist) => (
              <Link
                to={`/playlist/${playlist.id}`}
                key={playlist.id}
                className="w-full rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center gap-4 hover:bg-white/10 transition-all duration-200 group"
              >
                <PlaylistCover coverImageUrls={playlist.coverImageUrls} sizeClass="w-16 h-16" />
                <div className="flex-1 text-left min-w-0">
                  <h4 className="text-[15px] font-medium text-white truncate mb-1">{playlist.name}</h4>
                  <p className="text-[12px] text-gray-400">{playlist.trackCount} треків</p>
                </div>
                <Music className="w-5 h-5 text-gray-500 flex-shrink-0" />
              </Link>
            ))}
          </div>
        </div>

        {/* My Memories Section */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[18px] font-semibold text-white">Мої спогади</h3>
            <Link to="/my-memories" className="flex items-center gap-1 text-[13px] text-purple-400 hover:text-purple-300 transition-colors">
              Переглянути всі
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="space-y-3">
            {myMemories.length === 0 && (
              <p className="text-[13px] text-gray-500">Ви ще не залишили жодного спогаду.</p>
            )}
            {myMemories.map((memory) => (
              <button type="button" className="block w-full text-left" onClick={() => void playTrack(memory.trackId)} key={memory.memoryId}>
                <div
                  className="rounded-2xl bg-gradient-to-br from-purple-900/20 to-purple-950/20 border border-purple-500/20 p-4 backdrop-blur-sm hover:from-purple-900/30 hover:to-purple-950/30 transition-colors cursor-pointer"
                >
                  <div className="flex gap-3 mb-3">
                    <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/10 flex-shrink-0">
                      <ImageWithFallback
                        src={memory.coverImageUrl ?? ''}
                        alt={memory.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-medium text-white truncate">{memory.title}</p>
                      <p className="text-[12px] text-gray-400 truncate">{memory.artistName}</p>
                    </div>
                    <Heart className="w-5 h-5 text-purple-400 flex-shrink-0 fill-purple-400" />
                  </div>
                  <p className="text-[13px] text-gray-300 leading-relaxed line-clamp-3">{memory.memoryContent}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Settings and Account Section */}
        <div>
          <h3 className="text-[18px] font-semibold text-white mb-4">Налаштування та акаунт</h3>
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            {settingsItems.map((item, index) => {
              const content = (
                <>
                  <item.icon className={`w-5 h-5 ${item.color}`} />
                  <span className={`text-[15px] flex-1 text-left ${item.color}`}>{item.label}</span>
                  {'comingSoon' in item && item.comingSoon ? <ComingSoonBadge /> : null}
                  <ChevronRight className="w-5 h-5 text-gray-500" />
                </>
              );

              if (item.onClick) {
                return (
                  <button
                    key={item.id}
                    onClick={item.onClick}
                    className={`w-full px-4 py-4 flex items-center gap-4 hover:bg-white/5 transition-colors ${index !== settingsItems.length - 1 ? 'border-b border-white/10' : ''
                      }`}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <Link
                  to={item.path || '#'}
                  key={item.id}
                  className={`w-full px-4 py-4 flex items-center gap-4 hover:bg-white/5 transition-colors ${index !== settingsItems.length - 1 ? 'border-b border-white/10' : ''
                    }`}
                >
                  {content}
                </Link>
              );
            })}
          </div>
        </div>

      </div>

      {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 h-20 bg-[#0a0a0a]/95 backdrop-blur-xl border-t border-white/10">
        <div className="flex items-center justify-around h-full px-6">
          <Link to="/home" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
            <HomeIcon className="w-6 h-6" />
            <span className="text-[11px]">Домівка</span>
          </Link>
          <Link to="/search" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
            <Search className="w-6 h-6" />
            <span className="text-[11px]">Пошук</span>
          </Link>
          <Link to="/library" className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors">
            <Library className="w-6 h-6" />
            <span className="text-[11px]">Бібліотека</span>
          </Link>
          <button className="flex flex-col items-center gap-1 text-purple-400">
            <UserIcon className="w-6 h-6" />
            <span className="text-[11px] font-medium">Профіль</span>
          </button>
        </div>
      </div>

      {/* Hide scrollbar globally for carousels */}
      <style>{`
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
}
