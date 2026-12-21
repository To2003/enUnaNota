'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { copy } from '@/lib/copy/es-AR';
import { useScreenAudio } from '@/lib/audio/useScreenAudio';
import { useGame } from '@/lib/game/store';
import { errorIsFatal, useRoom } from '@/lib/game/useRoom';
import { AudioUnlock } from '@/components/game/AudioUnlock';
import { RoomLost } from '@/components/game/RoomLost';
import { ScreenView } from '@/components/game/ScreenView';
import { ServerStatus } from '@/components/ui/ServerStatus';

export default function ScreenPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const { actions, retryNow } = useRoom(code, 'screen');
  const status = useGame((s) => s.status);
  const error = useGame((s) => s.error);
  const connected = useGame((s) => s.connected);
  const [unlocked, setUnlocked] = useState(false);
  const { audioLoaded, audioReady } = actions;
  const onLoaded = useCallback((round: number) => audioLoaded(round), [audioLoaded]);
  useScreenAudio(onLoaded);
  // The server forgets audio readiness on reconnect: report it again after every join.
  useEffect(() => {
    if (unlocked && status === 'joined') audioReady(true);
  }, [unlocked, status, audioReady]);

  if (status === 'lost') return <RoomLost code={code} role="screen" onRebuilt={retryNow} big />;

  if (status === 'error' && errorIsFatal(error?.code)) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6">
        <p className="font-display text-4xl font-bold">
          {error?.code === 'ROOM_NOT_FOUND' ? copy.errors.roomNotFound : error?.message}
        </p>
        <Link href="/" className="text-violeta-claro underline underline-offset-4">
          LaSaco
        </Link>
      </main>
    );
  }

  return (
    <>
      {!unlocked && <AudioUnlock onUnlocked={() => setUnlocked(true)} />}
      {!connected && (
        <div className="fixed inset-x-0 top-0 z-40 flex justify-center bg-rosa py-1">
          <ServerStatus className="text-white" />
        </div>
      )}
      {status === 'joined' || status === 'reconnecting' ? (
        <ScreenView actions={actions} />
      ) : (
        <main className="flex min-h-dvh items-center justify-center">
          <ServerStatus />
        </main>
      )}
    </>
  );
}
