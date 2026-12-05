import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PlaylistToggleButton from './PlaylistToggleButton';
import type { TrackPlaylists } from './useTrackPlaylists';

interface SaveToPlaylistDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playlists: TrackPlaylists;
}

/** Діалог повноекранного плеєра: створити плейлист або додати / прибрати поточний трек. */
export default function SaveToPlaylistDialog({ open, onOpenChange, playlists }: Readonly<SaveToPlaylistDialogProps>) {
  const {
    userPlaylists,
    loadingPlaylists,
    newPlaylistName,
    setNewPlaylistName,
    playlistOpBusy,
    createPlaylist,
    toggleTrackInPlaylist,
  } = playlists;

  let list;
  if (loadingPlaylists) {
    list = <div className="text-sm text-gray-400 py-4 text-center">Завантаження...</div>;
  } else if (userPlaylists.length === 0) {
    list = <div className="text-sm text-gray-400 py-4 text-center">Ще немає плейлистів</div>;
  } else {
    list = userPlaylists.map((p) => (
      <div key={p.id} className="flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-white/5 transition-colors">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-12 h-12 flex-shrink-0">
            <img src={p.coverImageUrls?.[0] ?? ''} alt="cover" className="w-full h-full object-cover rounded-md" />
          </div>
          <div className="min-w-0">
            <div className="text-sm text-white truncate">{p.name}</div>
            <div className="text-xs text-gray-400">{p.trackCount} треків</div>
          </div>
        </div>
        <PlaylistToggleButton
          contains={p.containsTrack}
          busy={Boolean(playlistOpBusy[p.id])}
          onClick={() => void toggleTrackInPlaylist(p.id, p.containsTrack)}
          className="w-10 h-10 flex-shrink-0 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors disabled:opacity-50"
          iconClassName="w-5 h-5"
        />
      </div>
    ));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-[#0b0b0b] border border-white/10 text-white">
        <DialogHeader className="text-center">
          <DialogTitle>Додати до плейлиста</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createPlaylist()}
              placeholder="Нова назва плейлиста"
              className="flex-1 rounded-lg bg-white/5 border border-white/10 p-2 text-sm text-white outline-none focus:border-purple-500/50"
            />
            <button
              onClick={createPlaylist}
              disabled={loadingPlaylists || !newPlaylistName.trim()}
              className="rounded-full bg-purple-600 px-4 py-2 text-sm text-white font-medium hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Створити
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto space-y-2 pr-2">{list}</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
