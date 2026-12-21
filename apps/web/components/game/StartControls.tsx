'use client';
import { useState } from 'react';
import type { PublicRoomState, SimpleAck } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Button } from '@/components/ui/Button';

type Ack = Promise<SimpleAck>;

function useAckAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (send: () => Ack) => {
    setError(null);
    setBusy(true);
    try {
      const ack = await send();
      if (!ack.ok) setError(ack.message);
    } catch {
      setError(copy.errors.generic);
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run };
}

/**
 * Start button of the lobby. After a rematch (ADR-011) it becomes a choice: only the songs
 * nobody heard yet in this room, or everything shuffled again.
 */
export function StartControls({
  s,
  start,
  blocker,
  big = false,
}: {
  s: PublicRoomState;
  start: (skipPlayed: boolean) => Ack;
  blocker: string | null;
  big?: boolean;
}) {
  const { error, busy, run } = useAckAction();
  const fresh = s.trackCount - s.playedTrackCount;
  const size = big ? 'min-h-16 px-10 text-3xl' : 'min-h-16 text-2xl';
  const note =
    error ?? blocker ?? (s.playedTrackCount > 0 && fresh === 0 ? copy.lobby.allPlayed : null);

  if (s.playedTrackCount === 0) {
    return (
      <div className={`flex gap-3 ${big ? 'items-center gap-4' : 'flex-col'}`}>
        <Button
          className={size}
          disabled={!!blocker || busy}
          onClick={() => run(() => start(false))}
        >
          {copy.lobby.start}
        </Button>
        {note && <p className={big ? 'text-xl text-niebla' : 'text-center text-niebla'}>{note}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className={`font-display font-bold ${big ? 'text-3xl' : 'text-center text-xl'}`}>
        {copy.lobby.rematchTitle}
      </p>
      <div className={`flex gap-3 ${big ? 'flex-wrap' : 'flex-col'}`}>
        <Button
          className={size}
          disabled={!!blocker || busy || fresh === 0}
          onClick={() => run(() => start(true))}
        >
          {copy.lobby.startFresh(fresh)}
        </Button>
        <Button
          variant="secondary"
          className={size}
          disabled={!!blocker || busy}
          onClick={() => run(() => start(false))}
        >
          {copy.lobby.startAll}
        </Button>
      </div>
      {note && <p className={big ? 'text-xl text-niebla' : 'text-center text-niebla'}>{note}</p>}
    </div>
  );
}

/** "Revancha" at the end of the game: same room, same players, same songs (ADR-011). */
export function RematchButton({ rematch, big = false }: { rematch: () => Ack; big?: boolean }) {
  const { error, busy, run } = useAckAction();
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        className={big ? 'min-h-16 px-12 text-3xl' : 'min-h-14 w-full text-xl'}
        disabled={busy}
        onClick={() => run(rematch)}
      >
        {copy.game.rematch}
      </Button>
      <p className={big ? 'text-xl text-niebla' : 'text-center text-sm text-niebla'}>
        {error ?? copy.game.rematchHint}
      </p>
    </div>
  );
}
