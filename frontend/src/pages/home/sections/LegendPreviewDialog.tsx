import { Sparkles } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { TrackResponseDto } from '@/services/tracks';

interface LegendPreviewDialogProps {
  track: TrackResponseDto | null;
  onClose: () => void;
  onPlay: () => Promise<void>;
}

/** Легенда обраного треку з кнопкою «Послухати». */
export default function LegendPreviewDialog({ track, onClose, onPlay }: Readonly<LegendPreviewDialogProps>) {
  return (
    <Dialog open={!!track} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md bg-[#0b0b0b] border border-white/10 text-white z-[100]">
        <DialogHeader className="text-center">
          <DialogTitle className="flex items-center justify-center gap-2 text-amber-400">
            <Sparkles className="w-5 h-5" />
            Легенда від автора
          </DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <p className="text-[15px] text-gray-300 leading-relaxed whitespace-pre-wrap text-center italic">
            "{track?.legend}"
          </p>
          <div className="mt-6 flex flex-col items-center gap-2">
            <p className="text-[16px] font-semibold text-white">{track?.title}</p>
            <p className="text-[14px] text-gray-400">{track?.artistName}</p>
          </div>
        </div>
        <div className="flex justify-center mt-2 pb-2">
          <button
            onClick={() => void onPlay()}
            className="px-8 py-3 rounded-full bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-500 hover:to-orange-400 text-white font-medium shadow-lg shadow-orange-500/30 transition-all duration-200 hover:scale-105"
          >
            Послухати
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
