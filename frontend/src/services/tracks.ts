import { apiRequest } from './api';
import type { Track } from '@/types';
import type { LikedTracksCollection } from '@/types';

export type TrackResponseDto = Track & {
  createdAt?: string;
  albumId?: string;
  isLiked?: boolean;
};

export type CreateTrackRequestDto = {
  title: string;
  artistName: string;
  coverImageUrl?: string;
  duration: number;
  locationName: string;
  storageFileKey: string;
  albumId: string;
  legend?: string;
};

export async function getTrackById(id: string) {
  return apiRequest<TrackResponseDto>(`/api/tracks/${id}`);
}

/** Alias used by audioStore */
export const getTrack = getTrackById;

export type TrackFeedResponse = {
  tracks: TrackResponseDto[];
  city: string | null;
  hasMore: boolean;
};

export async function getFeed(options: { limit?: number; skip?: number } = {}) {
  const params = new URLSearchParams();
  if (options.limit != null) params.append('limit', String(options.limit));
  if (options.skip != null && options.skip > 0) params.append('skip', String(options.skip));
  const qs = params.toString();
  return apiRequest<TrackFeedResponse>(`/api/tracks/feed${qs ? `?${qs}` : ''}`);
}

/** Сервер віддає сторінку (за замовчуванням 50, максимум 100 треків). */
export async function getNearbyTracks(
  locationName?: string,
  query?: string,
  page: { limit?: number; skip?: number } = {},
) {
  const params = new URLSearchParams();
  if (locationName) params.append('locationName', locationName);
  if (query) params.append('q', query);
  if (page.limit != null) params.append('limit', String(page.limit));
  if (page.skip != null && page.skip > 0) params.append('skip', String(page.skip));

  const queryString = params.toString();
  return apiRequest<TrackResponseDto[]>(`/api/tracks/nearby${queryString ? `?${queryString}` : ''}`);
}

export const getTracks = getNearbyTracks;

export async function getFeaturedLegends() {
  return apiRequest<TrackResponseDto[]>('/api/tracks/legends/featured');
}

export async function getRandomTrack() {
  return apiRequest<TrackResponseDto>('/api/tracks/random');
}

export async function createTrack(payload: CreateTrackRequestDto) {
  return apiRequest<TrackResponseDto>('/api/tracks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteTrack(id: string) {
  return apiRequest<void>(`/api/tracks/${id}`, {
    method: 'DELETE',
  });
}

export type TrackLikeToggleResponse = {
  isLiked: boolean;
};

export async function toggleTrackLike(trackId: string): Promise<TrackLikeToggleResponse> {
  return apiRequest<TrackLikeToggleResponse>(`/api/Tracks/${encodeURIComponent(trackId)}/like`, {
    method: 'POST',
  });
}

export async function getLikedTracks(): Promise<LikedTracksCollection> {
  return apiRequest<LikedTracksCollection>(`/api/Tracks/liked`);
}

/** Треки, які завантажив поточний користувач. */
export async function getMyTracks() {
  return apiRequest<TrackResponseDto[]>('/api/tracks/mine');
}
