import { AnimatePresence, motion } from 'framer-motion';
import PlaylistToggleButton from './PlaylistToggleButton';
import type { TrackPlaylists } from './useTrackPlaylists';

interface SaveToPlaylistPopoverProps {
  open: boolean;
  playlists: TrackPlaylists;
}

/** Компактний вибір плейлиста над міні-плеєром. */
export default function SaveToPlaylistPopover({ open, playlists }: Readonly<SaveToPlaylistPopoverProps>) {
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
    list = <div className="text-sm text-gray-400">Завантаження…</div>;
  } else if (userPlaylists.length === 0) {
    list = <div className="text-sm text-gray-400">Немає плейлистів</div>;
  } else {
    list = userPlaylists.map((p) => (
      <div key={p.id} className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-white/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10">
            <img src={p.coverImageUrls?.[0] ?? ''} alt="cover" className="w-full h-full object-cover rounded-md" />
          </div>
          <div>
            <div className="text-sm text-white">{p.name}</div>
            <div className="text-xs text-gray-400">{p.trackCount} треків</div>
          </div>
        </div>
        <div>
          <PlaylistToggleButton
            contains={p.containsTrack}
            busy={Boolean(playlistOpBusy[p.id])}
            onClick={() => void toggleTrackInPlaylist(p.id, p.containsTrack)}
            className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center"
            iconClassName="w-4 h-4"
            keySuffix="-mini"
          />
        </div>
      </div>
    ));
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute right-0 bottom-full mb-2 w-72 rounded-2xl bg-[#0b0b0b] border border-white/10 shadow-2xl p-3 z-50">
          <div className="mb-2 flex items-center gap-2">
            <input value={newPlaylistName} onChange={(e) => setNewPlaylistName(e.target.value)} placeholder="Нова назва плейлиста" className="flex-1 rounded-lg bg-white/5 border border-white/10 p-2 text-sm text-white outline-none" />
            <button onClick={createPlaylist} className="rounded-full bg-purple-600 px-3 py-1 text-sm text-white">Створити</button>
          </div>
          <div className="max-h-56 overflow-auto">{list}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
