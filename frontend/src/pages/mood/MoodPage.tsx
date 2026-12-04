import { useParams } from 'react-router';
import { MoodPlaylistPage } from '@/components/MoodPlaylistPage';
import NotFound from '@/pages/NotFound';
import { moods } from './moods';

export default function MoodPage() {
  const { slug = '' } = useParams();
  const mood = moods[slug];
  return mood ? <MoodPlaylistPage {...mood} /> : <NotFound />;
}
