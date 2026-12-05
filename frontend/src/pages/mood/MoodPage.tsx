import { useParams } from 'react-router';
import { Music } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';
import NotFound from '@/pages/NotFound';
import { moods } from './moods';

// Добірок за настроєм на бекенді ще немає — показуємо «скоро», а не вигадані треки
export default function MoodPage() {
  const { slug = '' } = useParams();
  const mood = moods[slug];
  if (!mood) return <NotFound />;
  return (
    <ComingSoon
      title={mood.name}
      icon={Music}
      description={`${mood.subtitle}. Добірки за настроєм з треками місцевих артистів скоро з'являться.`}
      backTo="/home"
    />
  );
}
