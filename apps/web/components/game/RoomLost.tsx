'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { copy } from '@/lib/copy/es-AR';
import { createRoom } from '@/lib/game/createRoom';
import { storage } from '@/lib/game/storage';
import { Button } from '@/components/ui/Button';
import { ServerStatus } from '@/components/ui/ServerStatus';

/**
 * The room vanished (server restart). The host can rebuild it with the same songs and, when the
 * server keeps ROOM_SECRET, the same code: everybody else is retrying and gets back in by
 * themselves (ADR-012).
 */
export function RoomLost({
  code,
  role,
  onRebuilt,
  big = false,
}: {
  code: string;
  role: 'player' | 'screen';
  onRebuilt: () => void;
  big?: boolean;
}) {
  const router = useRouter();
  const [hostToken] = useState(() => storage.hostToken(code));
  const [recipe] = useState(() => storage.recipe(code));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canRebuild = !!hostToken && !!recipe?.deezerIds.length;

  const rebuild = async () => {
    if (!hostToken || !recipe) return;
    setBusy(true);
    setError(null);
    const ack = await createRoom(recipe.deezerIds, recipe.settings, { code, hostToken });
    setBusy(false);
    if (!ack.ok) return setError(ack.message);
    if (ack.code === code) return onRebuilt();
    // The server lost its secret too: the room lives under a new code.
    router.push(role === 'screen' ? `/p/${ack.code}/screen` : `/p/${ack.code}`);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 py-8 text-center">
      <h1
        className={`max-w-3xl font-display font-extrabold leading-tight ${big ? 'text-6xl' : 'text-3xl'}`}
      >
        {copy.lost.title}
      </h1>
      {canRebuild ? (
        <>
          <Button
            className={big ? 'min-h-16 px-10 text-3xl' : 'min-h-14 w-full max-w-sm text-xl'}
            disabled={busy}
            onClick={() => void rebuild()}
          >
            {busy ? copy.lost.rebuilding : copy.lost.rebuild(recipe.deezerIds.length)}
          </Button>
          <p className={`max-w-md text-niebla ${big ? 'text-xl' : ''}`}>
            {error ?? copy.lost.hostHint}
          </p>
        </>
      ) : (
        <>
          <p className={`max-w-md text-niebla ${big ? 'text-xl' : ''}`}>{copy.lost.waiting}</p>
          <ServerStatus />
          <p className="max-w-sm text-sm text-niebla">
            {copy.lost.newCode}{' '}
            <Link href="/" className="text-violeta-claro underline underline-offset-4">
              LaSaco
            </Link>
          </p>
        </>
      )}
    </main>
  );
}
