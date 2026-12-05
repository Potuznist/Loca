import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Cloud, Heart, ListMusic, Pause, Play } from 'lucide-react';
import { useAudioStore } from '@/stores/audioStore';
import { formatDuration } from '@/utils/duration';
import SaveToPlaylistPopover from './SaveToPlaylistPopover';
import type { PlayerViewProps } from './types';

interface MiniPlayerProps extends PlayerViewProps {
  /** Чи є на сторінці нижня навігація — тоді плеєр піднімається над нею */
  hasBottomNav: boolean;
}

/** Компактний плеєр унизу сторінок. */
export default function MiniPlayer({ track, title, artist, like, memories: memoryState, playlists, renderMemoryComposer, hasBottomNav }: Readonly<MiniPlayerProps>) {
  const { isPlaying, currentTime, duration, togglePlay, seek } = useAudioStore();
  const { memories, visibleIndex, showMemoryInput, setShowMemoryInput } = memoryState;
  const [showSavePopover, setShowSavePopover] = useState(false);
  const progressPercent = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  useEffect(() => {
    // Новий трек — закриваємо вибір плейлиста
    setShowSavePopover(false);
  }, [track?.id]);

  const toggleSavePopover = async () => {
    setShowSavePopover((s) => !s);
    if (!showSavePopover) await playlists.loadUserPlaylists();
  };

  return (
    <div className={`fixed ${hasBottomNav ? 'bottom-20' : 'bottom-3'} left-0 right-0 z-40 px-3 overflow-visible`}>
      <div className="relative mx-auto max-w-4xl overflow-visible rounded-2xl border border-white/15 bg-[#121212]/95 backdrop-blur-md shadow-2xl">
        {showMemoryInput ? renderMemoryComposer('right-3 bottom-full mb-3', 'w-[min(92vw,24rem)]') : null}

        <div className="flex items-center gap-3 px-4 py-3">
          <Link to="/now-playing" className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-white">{title}</p>
            <p className="truncate text-[12px] text-gray-400">{artist}</p>
            {memories.length > 0 ? <p className="truncate text-[11px] text-gray-500">“{memories[visibleIndex]?.content ?? ''}”</p> : null}
          </Link>

          <div className="text-[11px] text-gray-400 tabular-nums">{formatDuration(currentTime)} / {formatDuration(duration)}</div>

          <div className="flex items-center gap-1.5">
            {like.isAuthenticated ? (
              <button onClick={like.toggleLike} disabled={like.likeBusy} aria-label={like.isLiked ? 'Видалити з улюблених' : 'Додати до улюблених'} aria-pressed={like.isLiked} className={`h-9 w-9 rounded-full flex items-center justify-center ${like.isLiked ? 'text-purple-400' : 'text-gray-400 hover:text-white'}`}><Heart className="h-5 w-5" /></button>
            ) : (
              <span className="h-9 w-9" />
            )}

            <button onClick={() => setShowMemoryInput((s) => !s)} className="h-9 w-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white" aria-label="Додати спогад" aria-pressed={showMemoryInput} title="Додати спогад"><Cloud className="h-5 w-5" /></button>
            <div className="relative">
              <button onClick={toggleSavePopover} className="h-9 w-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white" aria-label="Додати до плейлиста" title="Додати до плейлиста">
                <ListMusic className="h-5 w-5" />
              </button>
              <SaveToPlaylistPopover open={showSavePopover} playlists={playlists} />
            </div>
          </div>

          <button onClick={togglePlay} aria-label={isPlaying ? 'Пауза' : 'Відтворити'} className="h-10 w-10 rounded-full bg-purple-600 hover:bg-purple-500 flex items-center justify-center">
            {isPlaying ? <Pause className="h-5 w-5 text-white" /> : <Play className="h-5 w-5 text-white" />}
          </button>
        </div>

        <div className="relative h-1.5 w-full overflow-hidden rounded-b-2xl bg-white/10 group">
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.1}
            value={duration > 0 ? currentTime : 0}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Позиція треку"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          />
          <span className="block h-full bg-gradient-to-r from-purple-500 to-purple-400 pointer-events-none" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
    </div>
  );
}
