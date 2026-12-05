import { ChevronLeft, Plus, Play, Trash2, ListMusic, Loader2 } from 'lucide-react';
import { Link } from 'react-router';
import PlaylistCover from '@/components/PlaylistCover';
import { useEffect, useState, type MouseEvent } from 'react';
import {
  createPlaylist,
  deletePlaylist,
  getPlaylistById,
  getPlaylists,
  type PlaylistResponseDto,
} from '@/services/playlists';
import { useAudioStore } from '@/stores/audioStore';

export default function LibraryPlaylists() {
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [playlists, setPlaylists] = useState<PlaylistResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const setContextQueue = useAudioStore((s) => s.setContextQueue);

  const load = async (signal?: { cancelled: boolean }) => {
    try {
      setLoading(true);
      const res = await getPlaylists();
      if (!signal?.cancelled) setPlaylists(res);
    } catch (err) {
      if (!signal?.cancelled) setError(err instanceof Error ? err.message : 'Не вдалося завантажити плейлисти.');
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  };

  useEffect(() => {
    const signal = { cancelled: false };
    void load(signal);
    return () => {
      signal.cancelled = true;
    };
  }, []);

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setIsCreating(true);
    setError(null);
    try {
      await createPlaylist(name);
      setNewName('');
      setShowCreate(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося створити плейлист.');
    } finally {
      setIsCreating(false);
    }
  };

  const handlePlay = async (event: MouseEvent, playlistId: string) => {
    // Кнопка всередині посилання — не переходимо на сторінку плейлиста
    event.preventDefault();
    event.stopPropagation();
    setBusyId(playlistId);
    try {
      const detail = await getPlaylistById(playlistId);
      const tracks = detail.tracks.map((t) => ({ ...t, locationName: t.locationName ?? '' }));
      if (tracks.length > 0) {
        await setContextQueue(tracks, 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося відтворити плейлист.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (event: MouseEvent, playlist: PlaylistResponseDto) => {
    event.preventDefault();
    event.stopPropagation();
    if (!window.confirm(`Видалити плейлист «${playlist.name}»?`)) return;
    setBusyId(playlist.id);
    try {
      await deletePlaylist(playlist.id);
      setPlaylists((list) => list.filter((p) => p.id !== playlist.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося видалити плейлист.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-12">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <Link aria-label="Назад" to="/library" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors">
            <ChevronLeft className="w-5 h-5 text-white" />
          </Link>
          <h1 className="text-[16px] font-medium text-white">Плейлисти</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setView(view === 'list' ? 'grid' : 'list')}
              className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors"
              aria-label="Змінити вигляд"
            >
              <ListMusic className="w-4 h-4 text-gray-400" />
            </button>
          </div>
        </div>
      </div>

      <div className="px-4">
        {/* Create playlist */}
        {showCreate ? (
          <div className="w-full rounded-2xl bg-white/5 border border-dashed border-purple-500/40 p-4 flex gap-2 mb-6">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate();
                if (e.key === 'Escape') setShowCreate(false);
              }}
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
            className="w-full rounded-2xl bg-white/5 border border-dashed border-purple-500/40 p-4 flex items-center gap-4 hover:bg-purple-500/5 transition-all duration-200 mb-6 group"
          >
            <div className="w-14 h-14 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center flex-shrink-0 group-hover:bg-purple-600/30 transition-colors">
              <Plus className="w-6 h-6 text-purple-400" />
            </div>
            <div className="text-left">
              <p className="text-[15px] font-medium text-white">Створити плейлист</p>
              <p className="text-[12px] text-gray-500">Зберігай улюблені треки разом</p>
            </div>
          </button>
        )}

        {error && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-900/20 border border-red-500/30 text-[13px] text-red-300">{error}</div>
        )}

        {/* Count */}
        <p className="text-[13px] text-gray-500 mb-4">{loading ? 'Завантаження…' : `${playlists.length} плейлистів`}</p>

        {/* List view */}
        {view === 'list' ? (
          <div className="space-y-2">
            {playlists.map((playlist) => (
              <Link
                to={`/playlist/${playlist.id}`}
                key={playlist.id}
                className="w-full rounded-xl bg-white/5 border border-white/10 p-3 flex items-center gap-3 hover:bg-white/10 transition-all duration-200 group"
              >
                <PlaylistCover coverImageUrls={playlist.coverImageUrls} />
                <div className="flex-1 min-w-0 text-left">
                  <p className="text-[14px] font-medium text-white truncate mb-0.5">{playlist.name}</p>
                  <p className="text-[12px] text-gray-400">{playlist.trackCount} треків</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {playlist.trackCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => void handlePlay(e, playlist.id)}
                      disabled={busyId === playlist.id}
                      aria-label="Відтворити плейлист"
                      className="w-8 h-8 rounded-full bg-purple-600/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg shadow-purple-500/30"
                    >
                      {busyId === playlist.id ? (
                        <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => void handleDelete(e, playlist)}
                    disabled={busyId === playlist.id}
                    aria-label="Видалити плейлист"
                    className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors opacity-0 group-hover:opacity-100"
                  >
                    <Trash2 className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          /* Grid view */
          <div className="grid grid-cols-2 gap-4">
            {playlists.map((playlist) => (
              <Link to={`/playlist/${playlist.id}`} key={playlist.id}>
                <div className="group cursor-pointer">
                  <div className="w-full aspect-square rounded-2xl overflow-hidden bg-white/5 border border-white/10 mb-2">
                    <PlaylistCover coverImageUrls={playlist.coverImageUrls} sizeClass="w-full h-full" />
                  </div>
                  <p className="text-[13px] font-medium text-white truncate">{playlist.name}</p>
                  <p className="text-[11px] text-gray-500">{playlist.trackCount} треків</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="h-8" />
    </div>
  );
}
