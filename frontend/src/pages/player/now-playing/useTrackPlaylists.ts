import { useCallback, useEffect, useState } from 'react';
import type { PlaylistResponseDto } from '@/services/playlists';

// Сервіс плейлистів вантажимо ліниво — він потрібен лише коли користувач відкриває вибір плейлиста
const loadPlaylistsService = () => import('@/services/playlists');

/** Плейлисти користувача з позначкою, чи є в них поточний трек, і дії над ними. */
export function useTrackPlaylists(trackId: string | undefined, isAuthenticated: boolean) {
  const [userPlaylists, setUserPlaylists] = useState<PlaylistResponseDto[]>([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistOpBusy, setPlaylistOpBusy] = useState<Record<string, boolean>>({});

  // Позначки containsTrack стосуються попереднього треку — скидаємо їх
  useEffect(() => {
    setUserPlaylists([]);
  }, [trackId]);

  const loadUserPlaylists = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingPlaylists(true);
      const res = await loadPlaylistsService().then((m) => m.getPlaylists(trackId));
      setUserPlaylists(res);
    } catch (err) {
      console.error('Failed to load playlists', err);
    } finally {
      setLoadingPlaylists(false);
    }
  }, [isAuthenticated, trackId]);

  const createPlaylist = useCallback(async () => {
    if (!newPlaylistName.trim()) return;
    try {
      setLoadingPlaylists(true);
      await loadPlaylistsService().then((m) => m.createPlaylist(newPlaylistName.trim()));
      setNewPlaylistName('');
      await loadUserPlaylists();
    } catch (err) {
      console.error('create playlist failed', err);
    } finally {
      setLoadingPlaylists(false);
    }
  }, [newPlaylistName, loadUserPlaylists]);

  const toggleTrackInPlaylist = useCallback(async (playlistId: string, contains?: boolean | null) => {
    if (!trackId) return;
    setPlaylistOpBusy((s) => ({ ...s, [playlistId]: true }));
    try {
      if (contains) {
        await loadPlaylistsService().then((m) => m.removeTrackFromPlaylist(playlistId, trackId));
      } else {
        await loadPlaylistsService().then((m) => m.addTrackToPlaylist(playlistId, trackId));
      }
      setUserPlaylists((list) => list.map((p) => (p.id === playlistId ? { ...p, containsTrack: !contains } : p)));
    } catch (err) {
      console.error('toggle track in playlist failed', err);
    } finally {
      setPlaylistOpBusy((s) => ({ ...s, [playlistId]: false }));
    }
  }, [trackId]);

  return {
    userPlaylists,
    loadingPlaylists,
    newPlaylistName,
    setNewPlaylistName,
    playlistOpBusy,
    loadUserPlaylists,
    createPlaylist,
    toggleTrackInPlaylist,
  };
}

export type TrackPlaylists = ReturnType<typeof useTrackPlaylists>;
