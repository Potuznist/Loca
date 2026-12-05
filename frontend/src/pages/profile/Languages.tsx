import { Globe } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';

export default function Languages() {
  return (
    <ComingSoon
      title="Мова застосунку"
      icon={Globe}
      description="Поки що застосунок доступний українською. Інші мови інтерфейсу з'являться згодом."
      backTo="/settings"
    />
  );
}
