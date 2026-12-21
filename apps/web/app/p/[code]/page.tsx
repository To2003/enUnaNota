'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { copy } from '@/lib/copy/es-AR';
import { useGame } from '@/lib/game/store';
import { storage } from '@/lib/game/storage';
import { errorIsFatal, useRoom } from '@/lib/game/useRoom';
import { useHydrated } from '@/lib/game/useHydrated';
import { JoinForm } from '@/components/game/JoinForm';
import { RoomLost } from '@/components/game/RoomLost';
import { PlayerView } from '@/components/game/PlayerView';
import { ServerStatus } from '@/components/ui/ServerStatus';

export default function PlayerPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const { join, actions, retryNow } = useRoom(code, 'player');
  const status = useGame((s) => s.status);
  const error = useGame((s) => s.error);
  const connected = useGame((s) => s.connected);
  const hydrated = useHydrated();

  if (!hydrated) return null;

  if (status === 'lost') return <RoomLost code={code} role="player" onRebuilt={retryNow} />;

  if (status === 'error' && errorIsFatal(error?.code)) {
    return (
      <Fatal
        message={
          error?.code === 'ROOM_NOT_FOUND' ? copy.errors.roomNotFound : (error?.message ?? '')
        }
      />
    );
  }

  if (status !== 'joined' && status !== 'reconnecting') {
    const hasToken = !!storage.playerToken(code);
    if (hasToken && status !== 'error')
      return (
        <Centered>
          <ServerStatus />
        </Centered>
      );
    return (
      <Centered>
        <JoinForm
          code={code}
          busy={status === 'joining' || !connected}
          error={error ? (error.code === 'BAD_NAME' ? copy.join.badName : error.message) : null}
          onJoin={(p) => void join(p)}
        />
        {!connected && <ServerStatus className="mt-6" />}
      </Centered>
    );
  }

  return (
    <>
      {!connected && (
        <p className="fixed inset-x-0 top-0 z-40 bg-rosa py-1 text-center text-sm font-bold text-white">
          {copy.server.lost}
        </p>
      )}
      <PlayerView actions={actions} />
    </>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-8">
      {children}
    </main>
  );
}

function Fatal({ message }: { message: string }) {
  return (
    <Centered>
      <p className="max-w-sm text-center font-display text-2xl font-bold">{message}</p>
      <Link href="/" className="mt-6 text-violeta-claro underline underline-offset-4">
        LaSaco
      </Link>
    </Centered>
  );
}
