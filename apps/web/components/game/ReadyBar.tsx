'use client';
import type { PublicPlayer, PublicRoomState } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Button } from '@/components/ui/Button';
import { Avatar } from './Avatar';

/** Who already said "seguimos" during the reveal (ADR-014). */
/** An older server (mid-deploy) does not send `readyIds` yet. */
function readyIdsOf(s: PublicRoomState): string[] {
  return (s as Partial<PublicRoomState>).readyIds ?? [];
}

export function ReadyBar({ s, big = false }: { s: PublicRoomState; big?: boolean }) {
  const readyIds = readyIdsOf(s);
  const players = s.players.filter((p) => p.connected);
  const ready = players.filter((p) => readyIds.includes(p.id)).length;
  return (
    <div className="flex flex-col items-center gap-3" aria-live="polite">
      <p className={`font-display font-bold text-niebla ${big ? 'text-3xl' : 'text-lg'}`}>
        {copy.game.readyCount(ready, players.length)}
      </p>
      <ul className="flex flex-wrap justify-center gap-2">
        {players.map((p) => (
          <li key={p.id} title={p.name}>
            <Avatar avatar={p.avatar} size={big ? 'md' : 'sm'} dim={!readyIds.includes(p.id)} />
          </li>
        ))}
      </ul>
      {big && <p className="text-xl text-niebla">{copy.game.readyHint}</p>}
    </div>
  );
}

export function ReadyButton({
  s,
  meP,
  onReady,
}: {
  s: PublicRoomState;
  meP: PublicPlayer;
  onReady: () => void;
}) {
  const isReady = readyIdsOf(s).includes(meP.id);
  return (
    <div className="flex w-full flex-col items-center gap-4">
      {isReady ? (
        <p className="text-center font-bold text-niebla">{copy.game.readyWait}</p>
      ) : (
        <Button onClick={onReady} className="min-h-16 w-full text-2xl">
          {copy.game.ready}
        </Button>
      )}
      <ReadyBar s={s} />
    </div>
  );
}
