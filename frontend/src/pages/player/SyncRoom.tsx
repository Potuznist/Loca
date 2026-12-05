import { Radio } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';

export default function SyncRoom() {
  return (
    <ComingSoon
      title="Синхронний стрім"
      icon={Radio}
      description="Скоро можна буде слухати музику разом із друзями в одній кімнаті та реагувати наживо."
      backTo="/home"
    />
  );
}
