'use client';
import type { Phase } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Button } from '@/components/ui/Button';

export interface HostActions {
  pause: () => void;
  resume: () => void;
  skip: () => void;
  next: () => void;
}

/** Pause / resume / skip / next (CU-15). Hidden in lobby and at the end. */
export function HostControls({
  phase,
  host,
  className = '',
}: {
  phase: Phase;
  host: HostActions;
  className?: string;
}) {
  if (phase === 'LOBBY' || phase === 'GAME_OVER') return null;
  const paused = phase === 'PAUSED';
  const canSkip = !paused && phase !== 'REVEAL' && phase !== 'SCOREBOARD';
  const canNext = phase === 'REVEAL' || phase === 'SCOREBOARD';
  return (
    <div
      role="group"
      aria-label={copy.host.controls}
      className={`flex flex-wrap items-center gap-2 ${className}`}
    >
      {paused ? (
        <Button onClick={host.resume} className="min-h-10 text-base">
          {copy.host.resume}
        </Button>
      ) : (
        <Button variant="secondary" onClick={host.pause} className="min-h-10 text-base">
          {copy.host.pause}
        </Button>
      )}
      {canSkip && (
        <Button variant="secondary" onClick={host.skip} className="min-h-10 text-base">
          {copy.host.skip}
        </Button>
      )}
      {canNext && (
        <Button variant="secondary" onClick={host.next} className="min-h-10 text-base">
          {copy.host.next}
        </Button>
      )}
    </div>
  );
}
