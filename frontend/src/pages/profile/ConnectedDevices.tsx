import { Smartphone } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';

export default function ConnectedDevices() {
  return (
    <ComingSoon
      title="Підключені пристрої"
      icon={Smartphone}
      description="Скоро тут буде список пристроїв, з яких виконано вхід, і можливість вийти з будь-якого з них."
      backTo="/settings"
    />
  );
}
