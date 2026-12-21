'use client';
import { useState } from 'react';
import { getSocket } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { storage } from '@/lib/game/storage';
import { useRoom } from '@/lib/game/useRoom';

function Room({ code, role }: { code: string; role: 'player' | 'screen' }) {
  const { join, actions } = useRoom(code, role);
  const s = useGame();
  const [name, setName] = useState('Dev');
  const [text, setText] = useState('');
  const btn = 'rounded-lg bg-noche-3 px-3 py-2 text-sm hover:bg-violeta/40';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {role === 'player' && s.status !== 'joined' && (
          <>
            <input
              className="rounded-lg bg-noche-2 px-3"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button className={btn} onClick={() => void join({ displayName: name })}>
              join
            </button>
          </>
        )}
        <button className={btn} onClick={actions.buzz}>
          buzz
        </button>
        <input
          className="rounded-lg bg-noche-2 px-3"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className={btn} onClick={() => actions.typed(text)}>
          typed
        </button>
        <button className={btn} onClick={actions.hum}>
          hum
        </button>
        <button className={btn} onClick={() => actions.vote('yes')}>
          yes
        </button>
        <button className={btn} onClick={() => actions.vote('no')}>
          no
        </button>
        <button className={btn} onClick={() => void actions.host.start()}>
          start
        </button>
        <button className={btn} onClick={actions.host.pause}>
          pause
        </button>
        <button className={btn} onClick={actions.host.resume}>
          resume
        </button>
        <button className={btn} onClick={actions.host.skip}>
          skip
        </button>
        <button className={btn} onClick={actions.host.next}>
          next
        </button>
      </div>
      <p className="text-sm text-niebla">
        status {s.status} · {s.connected ? 'online' : 'offline'} · me {s.playerId ?? '-'} · host{' '}
        {String(s.isHost)} · offset {Math.round(getSocket().clock.offset)} ms · rtt{' '}
        {getSocket().clock.rtt} ms
      </p>
      {s.error && (
        <p className="text-rojo">
          {s.error.code}: {s.error.message}
        </p>
      )}
      <pre className="max-h-[60vh] overflow-auto rounded-xl bg-noche-2 p-3 text-xs">
        {JSON.stringify(s.snapshot, null, 2)}
      </pre>
    </div>
  );
}

/** Raw page to try rooms with several tabs (M3). */
export default function DevRoomPage() {
  const [code, setCode] = useState('');
  const [role, setRole] = useState<'player' | 'screen' | null>(null);
  const [ids, setIds] = useState('900001,900002,900003,900004');

  async function create() {
    const { socket } = getSocket();
    const res = await socket.timeout(10000).emitWithAck('room:create', {
      settings: { songCount: 3 },
      source: {
        type: 'tracks',
        deezerIds: ids
          .split(',')
          .map((x) => Number(x.trim()))
          .filter(Boolean),
      },
    });
    if (res.ok) {
      storage.setHostToken(res.code, res.hostToken);
      setCode(res.code);
    } else alert(res.code);
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 p-6">
      <h1 className="font-display text-2xl font-bold">Sala cruda (dev)</h1>
      {!role && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="rounded-lg bg-noche-2 px-3 py-2"
            value={ids}
            onChange={(e) => setIds(e.target.value)}
            aria-label="deezer ids"
          />
          <button className="rounded-lg bg-violeta px-3 py-2" onClick={() => void create()}>
            crear
          </button>
          <input
            className="w-32 rounded-lg bg-noche-2 px-3 py-2 uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label="código"
          />
          <button
            className="rounded-lg bg-noche-3 px-3 py-2"
            disabled={code.length !== 6}
            onClick={() => setRole('player')}
          >
            jugador
          </button>
          <button
            className="rounded-lg bg-noche-3 px-3 py-2"
            disabled={code.length !== 6}
            onClick={() => setRole('screen')}
          >
            pantalla
          </button>
        </div>
      )}
      {role && <Room code={code} role={role} />}
    </main>
  );
}
