import { Bell } from 'lucide-react';
import ComingSoon from '@/components/ComingSoon';

export default function Notifications() {
  return (
    <ComingSoon
      title="Сповіщення"
      icon={Bell}
      description="Незабаром тут з'являтимуться новинки артистів з твого міста та відповіді на твої спогади."
      backTo="/profile"
    />
  );
}
