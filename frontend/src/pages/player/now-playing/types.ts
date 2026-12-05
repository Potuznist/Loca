import type { ReactNode } from 'react';
import type { TrackResponseDto } from '@/services/tracks';
import type { TrackLike } from './useTrackLike';
import type { useTrackMemories } from './useTrackMemories';
import type { TrackPlaylists } from './useTrackPlaylists';

/** Спільний стан, який NowPlaying передає повноекранному і міні-плеєру. */
export interface PlayerViewProps {
  track: TrackResponseDto | null;
  title: string;
  artist: string;
  like: TrackLike;
  memories: ReturnType<typeof useTrackMemories>;
  playlists: TrackPlaylists;
  /** Форма спогаду, позиціонована під конкретний вигляд плеєра */
  renderMemoryComposer: (positionClassName: string, panelWidthClassName: string) => ReactNode;
}
