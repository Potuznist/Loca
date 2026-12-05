import { Newspaper } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';

export default function LocalNews() {
  return (
    <ComingSoon
      title="Локальні новинки"
      icon={Newspaper}
      description="Скоро тут з'являться новини та релізи артистів з твого регіону. А поки — слухай стрічку місцевих артистів."
      backTo="/home"
    />
  );
}
