import { useCallback, useEffect, useRef, useState } from 'react';
import { createMemory, getAllMemories, getMyMemory, type MemoryResponseDto } from '@/services/memories';

const MEMORY_ROTATION_MS = 10000;

/** Спогади поточного треку: завантаження, ротація показаного спогаду і форма нового спогаду. */
export function useTrackMemories(trackId: string | undefined) {
  const [memories, setMemories] = useState<MemoryResponseDto[]>([]);
  const [visibleIndex, setVisibleIndex] = useState(0);
  const cycleRef = useRef<number | null>(null);
  const [loadingMemories, setLoadingMemories] = useState(false);

  const [showMemoryInput, setShowMemoryInput] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [myMemoryExists, setMyMemoryExists] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const stopCycling = () => {
      if (cycleRef.current) window.clearInterval(cycleRef.current);
      cycleRef.current = null;
    };

    async function load() {
      if (!trackId) {
        setMemories([]);
        setVisibleIndex(0);
        setMyMemoryExists(false);
        stopCycling();
        return;
      }

      setLoadingMemories(true);
      try {
        const all = await getAllMemories(trackId);
        if (cancelled) return;
        setMemories(all || []);

        const my = await getMyMemory(trackId).catch(() => null);
        setMyMemoryExists(Boolean(my && my.content));

        if (all && all.length > 1) {
          // Показуємо випадковий спогад і час від часу змінюємо його на інший
          stopCycling();
          setVisibleIndex(Math.floor(Math.random() * all.length));
          cycleRef.current = window.setInterval(() => {
            setVisibleIndex((prev) => {
              const choices = all.map((_, i) => i).filter((i) => i !== prev);
              return choices[Math.floor(Math.random() * choices.length)];
            });
          }, MEMORY_ROTATION_MS);
        } else {
          stopCycling();
          setVisibleIndex(0);
        }
      } catch (err) {
        console.error('Failed to load memories', err);
        setMemories([]);
        stopCycling();
      } finally {
        if (!cancelled) setLoadingMemories(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
      stopCycling();
    };
  }, [trackId]);

  const submitMemory = useCallback(async () => {
    if (!trackId || !memoryDraft.trim() || myMemoryExists || submitting) return;
    setSubmitting(true);
    try {
      await createMemory(trackId, memoryDraft.trim());
      setMemoryDraft('');
      setShowMemoryInput(false);
      setMyMemoryExists(true);
      const all = await getAllMemories(trackId);
      setMemories(all || []);
    } catch (err) {
      console.error('submit memory failed', err);
    } finally {
      setSubmitting(false);
    }
  }, [trackId, memoryDraft, myMemoryExists, submitting]);

  const cancelMemory = useCallback(() => {
    setShowMemoryInput(false);
    setMemoryDraft('');
  }, []);

  return {
    memories,
    visibleIndex,
    loadingMemories,
    showMemoryInput,
    setShowMemoryInput,
    memoryDraft,
    setMemoryDraft,
    myMemoryExists,
    submitting,
    submitMemory,
    cancelMemory,
  };
}
