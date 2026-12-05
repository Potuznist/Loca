interface MemoryComposerProps {
  positionClassName: string;
  panelWidthClassName: string;
  draft: string;
  onDraftChange: (value: string) => void;
  myMemoryExists: boolean;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}

/** Плаваюча панель для нового спогаду про трек. */
export default function MemoryComposer({
  positionClassName,
  panelWidthClassName,
  draft,
  onDraftChange,
  myMemoryExists,
  submitting,
  onCancel,
  onSubmit,
}: Readonly<MemoryComposerProps>) {
  let submitLabel = 'Надіслати';
  if (submitting) submitLabel = 'Відправка...';
  else if (myMemoryExists) submitLabel = 'Збережено';

  return (
    <div className={`absolute ${positionClassName} ${panelWidthClassName} z-50 pointer-events-none`}>
      <div className="pointer-events-auto rounded-2xl border border-white/10 bg-[#121212]/98 p-4 shadow-2xl shadow-black/50 backdrop-blur-xl">
        <textarea
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={myMemoryExists ? 'Ви вже залишили спогад для цього треку' : 'Поділіться своїм спогадом про цей трек'}
          className="w-full resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none placeholder:text-gray-500 focus:border-purple-500/50"
          rows={4}
          disabled={myMemoryExists || submitting}
        />
        <div className="mt-3 flex items-center justify-end gap-2">
          <button onClick={onCancel} className="rounded-full bg-white/5 px-3 py-1.5 text-sm text-white hover:bg-white/10" disabled={submitting}>Скасувати</button>
          <button onClick={onSubmit} className="rounded-full bg-purple-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60" disabled={submitting || myMemoryExists || !draft.trim()}>{submitLabel}</button>
        </div>
      </div>
    </div>
  );
}
