import { AnimatePresence, motion } from 'framer-motion';
import type { MemoryResponseDto } from '@/services/memories';

interface MemoryTickerProps {
  memories: MemoryResponseDto[];
  visibleIndex: number;
  loading: boolean;
}

/** Спогад слухача під назвою треку; кілька спогадів змінюють один одного з анімацією. */
export default function MemoryTicker({ memories, visibleIndex, loading }: Readonly<MemoryTickerProps>) {
  let content;
  if (loading) {
    content = (
      <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-gray-400">
        Завантаження спогадів...
      </motion.div>
    );
  } else if (memories.length > 1) {
    content = (
      <motion.div key={memories[visibleIndex]?.id ?? visibleIndex} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} className="text-sm text-gray-300">
        “{memories[visibleIndex]?.content}”
      </motion.div>
    );
  } else if (memories.length === 1) {
    content = (
      <motion.div key={memories[0].id} initial={{ opacity: 1 }} animate={{ opacity: 1 }} className="text-sm text-gray-300">
        “{memories[0].content}”
      </motion.div>
    );
  } else {
    content = (
      <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-gray-500">
        Поділіться своїм спогадом!
      </motion.div>
    );
  }

  return (
    <div className="relative mt-4 min-h-8">
      <AnimatePresence mode="wait">{content}</AnimatePresence>
    </div>
  );
}
