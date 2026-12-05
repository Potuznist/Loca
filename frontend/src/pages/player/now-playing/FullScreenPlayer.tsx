import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronsDown, Cloud, Heart, ListMusic, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Sparkles, Volume2 } from 'lucide-react';
import { useAudioStore } from '@/stores/audioStore';
import { formatDuration } from '@/utils/duration';
import CoverArt from './CoverArt';
import LegendDialog from './LegendDialog';
import MemoryTicker from './MemoryTicker';
import SaveToPlaylistDialog from './SaveToPlaylistDialog';
import type { PlayerViewProps } from './types';
import type { TrackLike } from './useTrackLike';

function likeButtonClass({ isAuthenticated, isLiked }: TrackLike) {
  if (!isAuthenticated) return 'text-white/30';
  return isLiked ? 'bg-white/10 text-purple-300' : 'text-white';
}

/** Повноекранний плеєр (/now-playing). */
export default function FullScreenPlayer({ track, title, artist, like, memories: memoryState, playlists, renderMemoryComposer }: Readonly<PlayerViewProps>) {
  const {
    isPlaying,
    isRepeating,
    isShuffleEnabled,
    currentTime,
    duration,
    togglePlay,
    toggleRepeat,
    toggleShuffle,
    seek,
    setVolume,
    volume,
    playPrevious,
    playNext,
  } = useAudioStore();
  const { memories, visibleIndex, showMemoryInput, setShowMemoryInput } = memoryState;
  const { userPlaylists, loadUserPlaylists } = playlists;

  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [showLegendModal, setShowLegendModal] = useState(false);

  useEffect(() => {
    // Новий трек — закриваємо вибір плейлиста
    setShowPlaylistModal(false);
  }, [track?.id]);

  const openPlaylistModal = async () => {
    setShowPlaylistModal(true);
    if (userPlaylists.length === 0) await loadUserPlaylists();
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] overflow-hidden bg-black text-white">
      <div className="relative flex h-full flex-col px-4 py-6">
        <Link to="/home" aria-label="Згорнути плеєр" className="absolute left-4 top-6 rounded-full bg-black/40 p-2">
          <ChevronsDown className="h-5 w-5 text-white" />
        </Link>

        <div className="flex flex-1 flex-col items-center justify-center gap-8 overflow-hidden pb-8 pt-14">
          <CoverArt src={track?.coverImageUrl} alt={`${title} cover`} className="h-72 w-72 rounded-3xl shadow-2xl shadow-black/40" />

          <div className="w-full max-w-2xl text-center">
            <h2 className="text-3xl font-extrabold tracking-tight">{title}</h2>
            <p className="mt-1 text-lg text-gray-300">{artist}</p>

            <MemoryTicker memories={memories} visibleIndex={visibleIndex} loading={memoryState.loadingMemories} />
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-5xl pb-2">
          <div className="relative mb-4 text-center pointer-events-none">
            {showMemoryInput ? renderMemoryComposer('left-1/2 bottom-full mb-4 -translate-x-1/2', 'w-[min(92vw,34rem)]') : null}
          </div>

          <div className="flex items-center justify-center gap-3 text-sm text-gray-300">
            <div className="w-14 text-right">{formatDuration(currentTime)}</div>

            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 0}
              step={0.1}
              value={duration > 0 ? currentTime : 0}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Позиція треку"
              className="w-full max-w-2xl"
            />

            <div className="w-14 text-left">{formatDuration(duration)}</div>
          </div>

          <div className="relative mt-6 flex items-center pointer-events-auto">
            <div className="flex-1 flex justify-end items-center gap-4">
              <button
                onClick={() => setShowLegendModal(true)}
                className="px-4 py-1.5 rounded-full bg-amber-600/20 text-amber-400 border border-amber-500/30 hover:bg-amber-600/30 transition-colors text-[13px] font-medium tracking-wide flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Легенда
              </button>
              <button onClick={() => setShowMemoryInput((s) => !s)} aria-label="Додати спогад" aria-pressed={showMemoryInput} className={`p-2 rounded-full ${showMemoryInput ? 'text-purple-400' : 'text-gray-300 hover:text-white'}`} title="Додати спогад"><Cloud className="h-6 w-6" /></button>
              <button onClick={toggleShuffle} aria-label="Перемішати" aria-pressed={isShuffleEnabled} className={`p-2 rounded-full ${isShuffleEnabled ? 'bg-white/10 text-purple-300' : 'text-white'}`}><Shuffle className="h-6 w-6" /></button>
              <button onClick={playPrevious} aria-label="Попередній трек" className="p-2 rounded-full text-white"><SkipBack className="h-8 w-8" /></button>
            </div>

            <div className="mx-6 flex items-center justify-center">
              <button onClick={togglePlay} aria-label={isPlaying ? 'Пауза' : 'Відтворити'} className="h-14 w-14 rounded-full bg-white text-black flex items-center justify-center shadow-lg shadow-black/30">{isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}</button>
            </div>

            <div className="flex-1 flex justify-start items-center gap-4">
              <button onClick={playNext} aria-label="Наступний трек" className="p-2 rounded-full text-white"><SkipForward className="h-8 w-8" /></button>
              <button onClick={like.toggleLike} disabled={like.likeBusy} aria-label={like.isLiked ? 'Видалити з улюблених' : 'Додати до улюблених'} aria-pressed={like.isLiked} className={`p-2 rounded-full ${likeButtonClass(like)}`}><Heart className="h-6 w-6" /></button>
              <button onClick={toggleRepeat} aria-label="Повтор" aria-pressed={isRepeating} className={`p-2 rounded-full ${isRepeating ? 'bg-white/10 text-purple-300' : 'text-white'}`}><Repeat className="h-6 w-6" /></button>
              <button onClick={openPlaylistModal} className="p-2 rounded-full text-white" aria-label="Додати до плейлиста" title="Додати до плейлиста">
                <ListMusic className="h-6 w-6" />
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2">
            <Volume2 className="h-5 w-5 text-gray-300" />
            <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Гучність" className="w-48" />
          </div>
        </div>

        <SaveToPlaylistDialog open={showPlaylistModal} onOpenChange={setShowPlaylistModal} playlists={playlists} />
        <LegendDialog open={showLegendModal} onOpenChange={setShowLegendModal} track={track} />
      </div>
    </div>
  );
}
