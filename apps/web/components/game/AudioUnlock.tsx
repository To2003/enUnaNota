'use client';
import { copy } from '@/lib/copy/es-AR';
import { audio } from '@/lib/audio/engine';

/** Mandatory overlay: without a tap iOS/Safari never plays (SPEC §8.3). */
export function AudioUnlock({ onUnlocked }: { onUnlocked: () => void }) {
  return (
    <button
      type="button"
      onClick={() => void audio.unlock().then((ok) => ok && onUnlocked())}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-noche/95 p-8 text-center backdrop-blur"
    >
      <span className="font-display text-5xl font-extrabold md:text-7xl">{copy.audio.unlock}</span>
      <span className="text-xl text-niebla">{copy.audio.unlockHint}</span>
    </button>
  );
}
