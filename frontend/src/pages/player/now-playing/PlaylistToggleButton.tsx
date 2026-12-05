import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus } from 'lucide-react';

interface PlaylistToggleButtonProps {
  contains?: boolean | null;
  busy: boolean;
  onClick: () => void;
  className: string;
  iconClassName: string;
  /** Різні ключі анімації для повноекранного й міні-плеєра */
  keySuffix?: string;
}

/** Кнопка «додати / прибрати з плейлиста» з анімованою іконкою. */
export default function PlaylistToggleButton({
  contains,
  busy,
  onClick,
  className,
  iconClassName,
  keySuffix = '',
}: Readonly<PlaylistToggleButtonProps>) {
  return (
    <button
      disabled={busy}
      onClick={onClick}
      aria-label={contains ? 'Прибрати з плейлиста' : 'Додати до плейлиста'}
      aria-pressed={Boolean(contains)}
      className={className}
    >
      <AnimatePresence mode="wait">
        {contains ? (
          <motion.span key={`check${keySuffix}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}><Check className={`${iconClassName} text-green-400`} /></motion.span>
        ) : (
          <motion.span key={`plus${keySuffix}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}><Plus className={`${iconClassName} text-white`} /></motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
