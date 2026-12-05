import { Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Track } from '@/types';

interface LegendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  track: Track | null;
}

/** Історія треку від автора. */
export default function LegendDialog({ open, onOpenChange, track }: Readonly<LegendDialogProps>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-[#0b0b0b] border border-white/10 text-white z-[100]">
        <DialogHeader className="text-center">
          <DialogTitle className="flex items-center justify-center gap-2 text-amber-400">
            <Sparkles className="w-5 h-5" />
            Легенда від автора
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className={`text-[15px] text-gray-300 leading-relaxed whitespace-pre-wrap text-center ${track?.legend ? 'italic' : ''}`}>
            {track?.legend ? `"${track.legend}"` : 'Для цього треку легенда ще не написана'}
          </p>
          <div className="mt-6 flex flex-col items-center gap-2">
            <p className="text-[16px] font-semibold text-white">{track?.title}</p>
            <p className="text-[14px] text-gray-400">{track?.artistName}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
