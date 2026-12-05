import { ChevronLeft, Plus, Check, Music, Loader2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { ImageWithFallback } from '@/components/ImageWithFallback';
import PlaylistCover from '@/components/PlaylistCover';
import { useCallback, useEffect, useState } from 'react';
import { useAudioStore } from '@/stores/audioStore';
import { getTrackById } from '@/services/tracks';
import {
  addTrackToPlaylist,
  createPlaylist,
  getPlaylists,
  removeTrackFromPlaylist,
  type PlaylistResponseDto,
} from '@/services/playlists';
import type { Track } from '@/types';

export default function AddToPlaylist() {
  const [searchParams] = useSearchParams();
  const queryTrackId = searchParams.get('trackId');
  const currentTrack = useAudioStore((s) => s.currentTrack);

  const [track, setTrack] = useState<Track | null>(queryTrackId ? null : currentTrack);
  const [playlists, setPlaylists] = useState<PlaylistResponseDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Трек беремо з ?trackId=..., інакше — поточний трек програвача
  useEffect(() => {
    if (!queryTrackId) {
      setTrack(currentTrack);
      return;
    }
    let cancelled = false;
    getTrackById(queryTrackId)
      .then((t) => !cancelled && setTrack(t))
      .catch(() => !cancelled && setError('Трек не знайдено.'));
    return () => {
      cancelled = true;
    };
  }, [queryTrackId, currentTrack]);

  const trackId = track?.id;

  const loadPlaylists = useCallback(async () => {
    if (!trackId) return;
    setIsLoading(true);
    try {
      setPlaylists(await getPlaylists(trackId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося завантажити плейлисти.');
    } finally {
      setIsLoading(false);
    }
  }, [trackId]);

  useEffect(() => {
    if (trackId) {
      void loadPlaylists();
    } else {
      setIsLoading(false);
    }
  }, [trackId, loadPlaylists]);

  const togglePlaylist = async (playlist: PlaylistResponseDto) => {
    if (!trackId || busy[playlist.id]) return;
    setBusy((b) => ({ ...b, [playlist.id]: true }));
    setError(null);
    try {
      if (playlist.containsTrack) {
        await removeTrackFromPlaylist(playlist.id, trackId);
      } else {
        await addTrackToPlaylist(playlist.id, trackId);
      }
      setPlaylists((list) =>
        list.map((p) =>
          p.id === playlist.id
            ? { ...p, containsTrack: !p.containsTrack, trackCount: p.trackCount + (p.containsTrack ? -1 : 1) }
            : p,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося оновити плейлист.');
    } finally {
      setBusy((b) => ({ ...b, [playlist.id]: false }));
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || !trackId) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await createPlaylist(name);
      await addTrackToPlaylist(created.id, trackId);
      setNewName('');
      setShowCreate(false);
      await loadPlaylists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося створити плейлист.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-24">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <Link aria-label="Назад" to="/now-playing" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
            <ChevronLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[18px] font-semibold text-white">Додати в плейлист</h1>
          <div className="w-10"></div>
        </div>
      </div>

      {!track ? (
        <div className="px-4 mt-10 text-center text-gray-400 text-[14px]">
          {error ?? 'Спочатку увімкніть трек, щоб додати його в плейлист.'}
        </div>
      ) : (
        <>
          {/* Current Track */}
          <div className="px-4 mb-6">
            <div className="rounded-2xl bg-gradient-to-br from-purple-900/30 to-purple-950/20 border border-purple-500/20 p-4">
              <p className="text-[11px] text-purple-400 uppercase tracking-wide font-medium mb-3">Додається трек</p>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-white/10 flex-shrink-0 shadow-lg">
                  <ImageWithFallback src={track.coverImageUrl ?? ''} alt={track.title} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-[16px] font-semibold text-white mb-1 truncate">{track.title}</h3>
                  <p className="text-[14px] text-gray-400 truncate">{track.artistName}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Create New Playlist */}
          <div className="px-4 mb-6">
            {showCreate ? (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex gap-2">
                <input
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleCreate()}
                  maxLength={200}
                  placeholder="Назва плейлиста"
                  className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[14px] text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
                />
                <button
                  onClick={() => void handleCreate()}
                  disabled={isCreating || !newName.trim()}
                  className="px-4 rounded-xl bg-purple-600 text-white text-[14px] font-medium disabled:opacity-50"
                >
                  {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Створити'}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowCreate(true)}
                className="w-full rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center gap-4 hover:bg-white/10 transition-all duration-200 group active:scale-[0.98]"
              >
                <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-purple-600/20 to-purple-700/20 border border-purple-500/30 flex items-center justify-center flex-shrink-0">
                  <Plus className="w-7 h-7 text-purple-400" />
                </div>
                <div className="flex-1 text-left">
                  <h3 className="text-[15px] font-semibold text-white mb-0.5">Створити новий плейлист</h3>
                  <p className="text-[12px] text-gray-400">З цим треком</p>
                </div>
              </button>
            )}
          </div>

          {error && (
            <div className="mx-4 mb-4 px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">{error}</div>
          )}

          {/* Playlists List */}
          <div className="px-4">
            <h2 className="text-[13px] text-gray-400 uppercase tracking-wide font-medium mb-3 px-1">Ваші плейлисти</h2>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
              </div>
            ) : playlists.length === 0 ? (
              <p className="text-[13px] text-gray-500 px-1">У вас ще немає плейлистів.</p>
            ) : (
              <div className="space-y-2">
                {playlists.map((playlist) => {
                  const isAdded = !!playlist.containsTrack;
                  return (
                    <button
                      key={playlist.id}
                      onClick={() => void togglePlaylist(playlist)}
                      disabled={busy[playlist.id]}
                      className={`w-full rounded-2xl border p-3 flex items-center gap-3 transition-all duration-200 active:scale-[0.98] disabled:opacity-60 ${
                        isAdded ? 'bg-purple-900/30 border-purple-500/40 hover:bg-purple-900/40' : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <PlaylistCover coverImageUrls={playlist.coverImageUrls} />
                      <div className="flex-1 text-left min-w-0">
                        <h3 className="text-[15px] font-medium text-white mb-1 truncate">{playlist.name}</h3>
                        <div className="flex items-center gap-2 text-[12px] text-gray-400">
                          <Music className="w-3 h-3" />
                          <span>{playlist.trackCount} треків</span>
                        </div>
                      </div>
                      <div
                        className={`w-9 h-9 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all duration-300 ${
                          isAdded ? 'bg-purple-600 border-purple-600 scale-110' : 'bg-transparent border-gray-600'
                        }`}
                      >
                        {isAdded ? <Check className="w-5 h-5 text-white" /> : <Plus className="w-5 h-5 text-gray-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <div className="h-8"></div>

      {/* Done Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a] to-transparent">
        <Link
          to="/now-playing"
          className="w-full h-14 rounded-full bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 flex items-center justify-center shadow-xl shadow-purple-500/30 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
        >
          <span className="text-[15px] font-semibold text-white">Готово</span>
        </Link>
      </div>
    </div>
  );
}
