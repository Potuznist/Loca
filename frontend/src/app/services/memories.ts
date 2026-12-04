import { apiRequest } from './api';

export type MemoryResponseDto = {
  id: string;
  trackId: string;
  userId: string;
  username: string;
  content: string;
  createdAt: string;
};

export type MemoryCarouselItemDto = {
  trackId: string;
  title: string;
  artistName: string;
  coverImageUrl?: string | null;
  username?: string | null;
  memoryId: string;
  memoryContent: string;
  createdAt: string;
};

export async function getMemoriesCarousel(limit = 20) {
  return apiRequest<MemoryCarouselItemDto[]>(`/api/memories/carousel?limit=${limit}`);
}

export async function createMemory(trackId: string, content: string) {
  return apiRequest<MemoryResponseDto>(`/api/tracks/${encodeURIComponent(trackId)}/memories`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

export async function getRandomMemory(trackId: string): Promise<MemoryResponseDto | null> {
  // 204 No Content -> null
  return apiRequest<MemoryResponseDto | null>(`/api/tracks/${encodeURIComponent(trackId)}/memories/random`);
}

/** Усі спогади поточного користувача (найновіші першими). */
export async function getMyMemories(): Promise<MemoryCarouselItemDto[]> {
  return apiRequest<MemoryCarouselItemDto[]>('/api/memories/mine');
}

export async function getMyMemory(trackId: string): Promise<MemoryResponseDto | null> {
  return apiRequest<MemoryResponseDto | null>(`/api/tracks/${encodeURIComponent(trackId)}/memories/mine`);
}

export async function getAllMemories(trackId: string): Promise<MemoryResponseDto[]> {
  return apiRequest<MemoryResponseDto[]>(`/api/tracks/${encodeURIComponent(trackId)}/memories`);
}
