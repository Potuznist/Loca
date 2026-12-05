import { useCallback, useEffect, useState } from 'react';
import { Link, useInRouterContext, useLocation } from 'react-router';
import { Pause, Play, SkipBack, SkipForward, Shuffle, Repeat, Volume2, ChevronsDown, Heart, Cloud, ListMusic, Sparkles } from 'lucide-react';
import { useAudioStore } from '@/stores/audioStore';
import { useAuth } from '@/context/AuthContext';
import { toggleTrackLike } from '@/services/tracks';
import CoverArt from './now-playing/CoverArt';
import LegendDialog from './now-playing/LegendDialog';
import MemoryComposer from './now-playing/MemoryComposer';
import MemoryTicker from './now-playing/MemoryTicker';
import SaveToPlaylistDialog from './now-playing/SaveToPlaylistDialog';
import SaveToPlaylistPopover from './now-playing/SaveToPlaylistPopover';
import { useTrackMemories } from './now-playing/useTrackMemories';
import { useTrackPlaylists } from './now-playing/useTrackPlaylists';

function formatTime(seconds: number): string {
  if (!seconds || Number.isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface NowPlayingProps {
  /** Чи є на сторінці нижня навігація — тоді міні-плеєр піднімається над нею */
  hasBottomNav?: boolean;
}

export default function NowPlaying({ hasBottomNav = false }: Readonly<NowPlayingProps>) {
  const inRouter = useInRouterContext();
  const location = useLocation();
  const isFullScreen = location.pathname === '/now-playing';

  const {
    currentTrack,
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
    syncTrackLikeInContext,
    isInitialized,
  } = useAudioStore();

  const { isAuthenticated } = useAuth();
  const [isLiked, setIsLiked] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);

  const memoryState = useTrackMemories(currentTrack?.id);
  const { memories, visibleIndex, showMemoryInput, setShowMemoryInput } = memoryState;

  const playlists = useTrackPlaylists(currentTrack?.id, isAuthenticated);
  const { userPlaylists, loadUserPlaylists } = playlists;

  const [showSavePopover, setShowSavePopover] = useState(false);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [showLegendModal, setShowLegendModal] = useState(false);

  useEffect(() => {
    setIsLiked(Boolean(currentTrack?.isLiked));
  }, [currentTrack?.id, currentTrack?.isLiked]);

  useEffect(() => {
    // Новий трек — закриваємо вибір плейлиста
    setShowSavePopover(false);
    setShowPlaylistModal(false);
  }, [currentTrack?.id]);

  const handleToggleLike = useCallback(async () => {
    if (!currentTrack?.id || !isAuthenticated || likeBusy) return;
    setLikeBusy(true);
    try {
      const { isLiked: next } = await toggleTrackLike(currentTrack.id);
      setIsLiked(next);
      syncTrackLikeInContext(currentTrack.id, next);
    } catch (err) {
      console.error('toggle like failed', err);
    } finally {
      setLikeBusy(false);
    }
  }, [currentTrack?.id, isAuthenticated, likeBusy, syncTrackLikeInContext]);

  const trackTitle = currentTrack?.title ?? 'Невідомий трек';
  const trackArtist = currentTrack?.artistName ?? 'Невідомий виконавець';
  const progressPercent = duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  const renderMemoryComposer = (positionClassName: string, panelWidthClassName: string) => (
    <MemoryComposer
      positionClassName={positionClassName}
      panelWidthClassName={panelWidthClassName}
      draft={memoryState.memoryDraft}
      onDraftChange={memoryState.setMemoryDraft}
      myMemoryExists={memoryState.myMemoryExists}
      submitting={memoryState.submitting}
      onCancel={memoryState.cancelMemory}
      onSubmit={memoryState.submitMemory}
    />
  );

  if (!inRouter) return null;
  if (!isInitialized) return null;

  // Повноекранний плеєр
  if (isFullScreen) {
    return (
      <div className="fixed inset-0 z-50 h-[100dvh] overflow-hidden bg-black text-white">
        <div className="relative flex h-full flex-col px-4 py-6">
          <Link to="/home" className="absolute left-4 top-6 rounded-full bg-black/40 p-2">
            <ChevronsDown className="h-5 w-5 text-white" />
          </Link>

          <div className="flex flex-1 flex-col items-center justify-center gap-8 overflow-hidden pb-8 pt-14">
            <CoverArt src={currentTrack?.coverImageUrl} alt={`${trackTitle} cover`} className="h-72 w-72 rounded-3xl shadow-2xl shadow-black/40" />

            <div className="w-full max-w-2xl text-center">
              <h2 className="text-3xl font-extrabold tracking-tight">{trackTitle}</h2>
              <p className="mt-1 text-lg text-gray-300">{trackArtist}</p>

              <MemoryTicker memories={memories} visibleIndex={visibleIndex} loading={memoryState.loadingMemories} />
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-5xl pb-2">
            <div className="relative mb-4 text-center pointer-events-none">
              {showMemoryInput ? renderMemoryComposer('left-1/2 bottom-full mb-4 -translate-x-1/2', 'w-[min(92vw,34rem)]') : null}
            </div>

            <div className="flex items-center justify-center gap-3 text-sm text-gray-300">
              <div className="w-14 text-right">{formatTime(currentTime)}</div>

              <input
                type="range"
                min={0}
                max={duration > 0 ? duration : 0}
                step={0.1}
                value={duration > 0 ? currentTime : 0}
                onChange={(e) => seek(Number(e.target.value))}
                className="w-full max-w-2xl"
              />

              <div className="w-14 text-left">{formatTime(duration)}</div>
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
                <button onClick={() => setShowMemoryInput((s) => !s)} className={`p-2 rounded-full ${showMemoryInput ? 'text-purple-400' : 'text-gray-300 hover:text-white'}`} title="Додати спогад"><Cloud className="h-6 w-6" /></button>
                <button onClick={toggleShuffle} className={`p-2 rounded-full ${isShuffleEnabled ? 'bg-white/10 text-purple-300' : 'text-white'}`}><Shuffle className="h-6 w-6" /></button>
                <button onClick={playPrevious} className="p-2 rounded-full text-white"><SkipBack className="h-8 w-8" /></button>
              </div>

              <div className="mx-6 flex items-center justify-center">
                <button onClick={togglePlay} className="h-14 w-14 rounded-full bg-white text-black flex items-center justify-center shadow-lg shadow-black/30">{isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}</button>
              </div>

              <div className="flex-1 flex justify-start items-center gap-4">
                <button onClick={playNext} className="p-2 rounded-full text-white"><SkipForward className="h-8 w-8" /></button>
                <button onClick={handleToggleLike} disabled={likeBusy} className={`p-2 rounded-full ${isAuthenticated ? (isLiked ? 'bg-white/10 text-purple-300' : 'text-white') : 'text-white/30'}`}><Heart className="h-6 w-6" /></button>
                <button onClick={toggleRepeat} className={`p-2 rounded-full ${isRepeating ? 'bg-white/10 text-purple-300' : 'text-white'}`}><Repeat className="h-6 w-6" /></button>
                <button onClick={async () => { setShowPlaylistModal(true); if (userPlaylists.length === 0) await loadUserPlaylists(); }} className="p-2 rounded-full text-white" title="Додати до плейлиста">
                  <ListMusic className="h-6 w-6" />
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center gap-2">
              <Volume2 className="h-5 w-5 text-gray-300" />
              <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-48" />
            </div>
          </div>

          <SaveToPlaylistDialog open={showPlaylistModal} onOpenChange={setShowPlaylistModal} playlists={playlists} />
          <LegendDialog open={showLegendModal} onOpenChange={setShowLegendModal} track={currentTrack} />
        </div>
      </div>
    );
  }

  // Міні-плеєр
  return (
    <div className={`fixed ${hasBottomNav ? 'bottom-20' : 'bottom-3'} left-0 right-0 z-40 px-3 overflow-visible`}>
      <div className="relative mx-auto max-w-4xl overflow-visible rounded-2xl border border-white/15 bg-[#121212]/95 backdrop-blur-md shadow-2xl">
        {showMemoryInput ? renderMemoryComposer('right-3 bottom-full mb-3', 'w-[min(92vw,24rem)]') : null}

        <div className="flex items-center gap-3 px-4 py-3">
          <Link to="/now-playing" className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-white">{trackTitle}</p>
            <p className="truncate text-[12px] text-gray-400">{trackArtist}</p>
            {memories.length > 0 ? <p className="truncate text-[11px] text-gray-500">“{memories[visibleIndex]?.content ?? ''}”</p> : null}
          </Link>

          <div className="text-[11px] text-gray-400 tabular-nums">{formatTime(currentTime)} / {formatTime(duration)}</div>

          <div className="flex items-center gap-1.5">
            {isAuthenticated ? (
              <button onClick={handleToggleLike} disabled={likeBusy} className={`h-9 w-9 rounded-full flex items-center justify-center ${isLiked ? 'text-purple-400' : 'text-gray-400 hover:text-white'}`}><Heart className="h-5 w-5" /></button>
            ) : (
              <span className="h-9 w-9" />
            )}

            <button onClick={() => setShowMemoryInput((s) => !s)} className="h-9 w-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white" title="Add a memory"><Cloud className="h-5 w-5" /></button>
            <div className="relative">
              <button onClick={async () => { setShowSavePopover((s) => !s); if (!showSavePopover) await loadUserPlaylists(); }} className="h-9 w-9 rounded-full flex items-center justify-center text-gray-400 hover:text-white" title="Додати до плейлиста">
                <ListMusic className="h-5 w-5" />
              </button>
              <SaveToPlaylistPopover open={showSavePopover} playlists={playlists} />
            </div>
          </div>

          <button onClick={togglePlay} className="h-10 w-10 rounded-full bg-purple-600 hover:bg-purple-500 flex items-center justify-center">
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
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          />
          <span className="block h-full bg-gradient-to-r from-purple-500 to-purple-400 pointer-events-none" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
    </div>
  );
}
