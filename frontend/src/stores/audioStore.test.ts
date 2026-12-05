import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@/types';

vi.mock('@/services/tracks', () => ({
  getTrack: vi.fn(),
}));

import { getTrack } from '@/services/tracks';
import { useAudioStore } from './audioStore';

function track(id: string, overrides: Partial<Track> = {}): Track {
  return {
    id,
    title: `Track ${id}`,
    artistName: 'Artist',
    duration: 100,
    locationName: 'Kyiv',
    streamUrl: `https://cdn/${id}.mp3`,
    ...overrides,
  };
}

function fakeAudio() {
  const audio = document.createElement('audio');
  vi.spyOn(audio, 'play').mockResolvedValue(undefined);
  vi.spyOn(audio, 'pause').mockImplementation(() => {});
  return audio;
}

describe('audioStore', () => {
  let audio: HTMLAudioElement;

  beforeEach(() => {
    localStorage.clear();
    audio = fakeAudio();
    useAudioStore.setState({
      currentTrack: null,
      currentPlaylist: [],
      currentIndex: -1,
      isShuffleEnabled: false,
      isRepeating: false,
      isPlaying: false,
      currentTime: 0,
      volume: 1,
      audioElement: audio,
    });
    vi.mocked(getTrack).mockReset();
  });

  it('toggles shuffle and repeat', () => {
    useAudioStore.getState().toggleShuffle();
    useAudioStore.getState().toggleRepeat();

    expect(useAudioStore.getState().isShuffleEnabled).toBe(true);
    expect(useAudioStore.getState().isRepeating).toBe(true);
  });

  it('applies volume to the audio element', () => {
    useAudioStore.getState().setVolume(0.4);

    expect(audio.volume).toBeCloseTo(0.4);
    expect(useAudioStore.getState().volume).toBe(0.4);
  });

  it('plays a queue from the given index using the existing stream URL', async () => {
    const queue = [track('a'), track('b'), track('c')];

    await useAudioStore.getState().setContextQueue(queue, 1);

    const state = useAudioStore.getState();
    expect(state.currentTrack?.id).toBe('b');
    expect(state.currentIndex).toBe(1);
    expect(audio.src).toBe('https://cdn/b.mp3');
    expect(audio.play).toHaveBeenCalled();
    expect(getTrack).not.toHaveBeenCalled();
  });

  it('refreshes the stream URL when moving to the next track', async () => {
    await useAudioStore.getState().setContextQueue([track('a'), track('b')], 0);
    vi.mocked(getTrack).mockResolvedValue({ ...track('b'), streamUrl: 'https://cdn/b-fresh.mp3' });

    await useAudioStore.getState().playNext();

    expect(getTrack).toHaveBeenCalledWith('b');
    expect(useAudioStore.getState().currentTrack?.streamUrl).toBe('https://cdn/b-fresh.mp3');
    expect(audio.src).toBe('https://cdn/b-fresh.mp3');
  });

  it('wraps around to the first track after the last one', async () => {
    await useAudioStore.getState().setContextQueue([track('a'), track('b')], 1);
    vi.mocked(getTrack).mockResolvedValue(track('a'));

    await useAudioStore.getState().playNext();

    expect(useAudioStore.getState().currentIndex).toBe(0);
  });

  it('does not play a track without a stream URL', async () => {
    vi.mocked(getTrack).mockResolvedValue(track('x', { streamUrl: null }));

    await useAudioStore.getState().setContextQueue([track('x', { streamUrl: null })], 0);

    expect(audio.play).not.toHaveBeenCalled();
    expect(useAudioStore.getState().isPlaying).toBe(false);
    expect(useAudioStore.getState().currentTrack).toBeNull();
  });

  it('syncs a like into the current track and the queue', async () => {
    await useAudioStore.getState().setContextQueue([track('a'), track('b')], 0);

    useAudioStore.getState().syncTrackLikeInContext('a', true);

    const state = useAudioStore.getState();
    expect(state.currentTrack?.isLiked).toBe(true);
    expect(state.currentPlaylist.find((t) => t.id === 'a')?.isLiked).toBe(true);
    expect(state.currentPlaylist.find((t) => t.id === 'b')?.isLiked).toBeUndefined();
  });

  it('stop pauses audio and clears the current track', async () => {
    await useAudioStore.getState().setContextQueue([track('a')], 0);

    useAudioStore.getState().stop();

    expect(audio.pause).toHaveBeenCalled();
    expect(useAudioStore.getState().currentTrack).toBeNull();
    expect(useAudioStore.getState().isPlaying).toBe(false);
  });
});
