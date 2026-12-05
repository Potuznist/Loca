import AuthActions from '@/components/AuthActions';
import { MoodCards } from '@/components/MoodCards';
import { useEffect, useState } from 'react';
import { getAlbums, type AlbumResponseDto } from '@/services/albums';
import { getNearbyTracks, getRandomTrack, getTrack, getFeaturedLegends, type TrackResponseDto } from '@/services/tracks';
import { getMemoriesCarousel, type MemoryCarouselItemDto } from '@/services/memories';
import { getProfile } from '@/services/users';
import { useAuth } from '@/context/AuthContext';
import { useAudioStore } from '@/stores/audioStore';
import AlbumsSection from './sections/AlbumsSection';
import HomeBottomNav from './sections/HomeBottomNav';
import HomeHero from './sections/HomeHero';
import LegendPreviewDialog from './sections/LegendPreviewDialog';
import LegendsSection from './sections/LegendsSection';
import MemoriesSection from './sections/MemoriesSection';
import NearbyTracksSection from './sections/NearbyTracksSection';
import NewTracksSection from './sections/NewTracksSection';
import RandomSongButton from './sections/RandomSongButton';

export default function Home() {
  const { user } = useAuth();
  const { setContextQueue } = useAudioStore();
  const [albums, setAlbums] = useState<AlbumResponseDto[]>([]);
  const [nearbyTracks, setNearbyTracks] = useState<TrackResponseDto[]>([]);
  const [legends, setLegends] = useState<TrackResponseDto[]>([]);
  const [selectedLegendTrack, setSelectedLegendTrack] = useState<TrackResponseDto | null>(null);
  const [carouselItems, setCarouselItems] = useState<MemoryCarouselItemDto[]>([]);
  const [city, setCity] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getAlbums(), getNearbyTracks(), getFeaturedLegends()])
      .then(([albumsData, tracksData, legendsData]) => {
        setAlbums(albumsData);
        setNearbyTracks(tracksData);
        setLegends(legendsData);
      })
      .catch((err) => {
        console.error(err);
        setError('Не вдалося завантажити дані');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    // Місто для банера; без профілю показуємо нейтральний текст
    getProfile()
      .then((profile) => setCity(profile.city ?? null))
      .catch((err) => console.error('Failed to load profile:', err));
  }, []);

  useEffect(() => {
    getMemoriesCarousel()
      .then((items) => {
        setCarouselItems(items);
      })
      .catch((err) => console.error('Failed to load memories carousel:', err));
  }, []);

  const handlePlayTrack = async (track: TrackResponseDto) => {
    const trackIndex = nearbyTracks.findIndex((t) => t.id === track.id);
    if (trackIndex !== -1) {
      await setContextQueue(nearbyTracks, trackIndex);
    }
  };

  const handleRandomSong = async () => {
    try {
      const randomTrack = await getRandomTrack();
      const trackIndex = nearbyTracks.findIndex((t) => t.id === randomTrack.id);
      if (trackIndex !== -1) {
        await setContextQueue(nearbyTracks, trackIndex);
      } else {
        await setContextQueue([randomTrack], 0);
      }
    } catch (err) {
      console.error('Failed to play random track:', err);
    }
  };

  const handlePlayMemoryTrack = async (trackId: string) => {
    try {
      const track = await getTrack(trackId);
      await setContextQueue([track], 0);
    } catch (err) {
      console.error('Failed to play track from memory card:', err);
    }
  };

  const handlePlayLegend = async () => {
    if (selectedLegendTrack) {
      await setContextQueue([selectedLegendTrack], 0);
      setSelectedLegendTrack(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0a0a0a] via-[#0f0f0f] to-[#0a0a0a] pb-24">
      <div className="sticky top-0 z-10 bg-gradient-to-b from-[#0a0a0a]/95 to-transparent backdrop-blur-md px-4 pt-6 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[20px] font-semibold text-white mb-0.5">
              Привіт, {user?.email.split('@')[0] ?? 'слухачу'}
            </h2>
            <p className="text-[13px] text-gray-400">Музика, що поруч</p>
          </div>
          <AuthActions />
        </div>
      </div>

      <div className="px-4 space-y-8 mt-6">
        <HomeHero city={city} />
        <RandomSongButton onPlay={() => void handleRandomSong()} />
        <NewTracksSection tracks={nearbyTracks} error={error} onPlay={(track) => void handlePlayTrack(track)} />

        <div>
          <h3 className="text-[20px] font-semibold text-white mb-4">За настроєм</h3>
          <MoodCards variant="row" />
        </div>

        <NearbyTracksSection tracks={nearbyTracks} onPlay={(track) => void handlePlayTrack(track)} />
        <AlbumsSection albums={albums} />
        <MemoriesSection items={carouselItems} onPlay={(trackId) => void handlePlayMemoryTrack(trackId)} />
        <LegendsSection legends={legends} onSelect={setSelectedLegendTrack} />
      </div>

      <HomeBottomNav />

      <LegendPreviewDialog track={selectedLegendTrack} onClose={() => setSelectedLegendTrack(null)} onPlay={handlePlayLegend} />

      <style>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}
