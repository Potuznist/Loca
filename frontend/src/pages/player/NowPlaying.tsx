import { useInRouterContext, useLocation } from 'react-router';
import { useAudioStore } from '@/stores/audioStore';
import { useAuth } from '@/context/AuthContext';
import FullScreenPlayer from './now-playing/FullScreenPlayer';
import MemoryComposer from './now-playing/MemoryComposer';
import MiniPlayer from './now-playing/MiniPlayer';
import type { PlayerViewProps } from './now-playing/types';
import { useTrackLike } from './now-playing/useTrackLike';
import { useTrackMemories } from './now-playing/useTrackMemories';
import { useTrackPlaylists } from './now-playing/useTrackPlaylists';

interface NowPlayingProps {
  /** Чи є на сторінці нижня навігація — тоді міні-плеєр піднімається над нею */
  hasBottomNav?: boolean;
}

/** Програвач: повноекранний на /now-playing, міні-плеєр на решті сторінок. Тут лише спільний стан. */
export default function NowPlaying({ hasBottomNav = false }: Readonly<NowPlayingProps>) {
  const inRouter = useInRouterContext();
  const location = useLocation();
  const isFullScreen = location.pathname === '/now-playing';

  const currentTrack = useAudioStore((state) => state.currentTrack);
  const isInitialized = useAudioStore((state) => state.isInitialized);
  const { isAuthenticated } = useAuth();

  const like = useTrackLike(currentTrack, isAuthenticated);
  const memoryState = useTrackMemories(currentTrack?.id);
  const playlists = useTrackPlaylists(currentTrack?.id, isAuthenticated);

  if (!inRouter) return null;
  if (!isInitialized) return null;

  const view: PlayerViewProps = {
    track: currentTrack,
    title: currentTrack?.title ?? 'Невідомий трек',
    artist: currentTrack?.artistName ?? 'Невідомий виконавець',
    like,
    memories: memoryState,
    playlists,
    renderMemoryComposer: (positionClassName, panelWidthClassName) => (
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
    ),
  };

  return isFullScreen ? <FullScreenPlayer {...view} /> : <MiniPlayer {...view} hasBottomNav={hasBottomNav} />;
}
