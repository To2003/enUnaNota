'use client';
import { useState } from 'react';
import type { JudgeMode, PublicRoomState, SimpleAck } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { Avatar } from './Avatar';

const MODES: Array<[JudgeMode, string, string]> = [
  ['none', copy.judge.none, copy.judge.noneHint],
  ['rotate', copy.judge.rotate, copy.judge.rotateHint],
  ['fixed', copy.judge.fixed, copy.judge.fixedHint],
];

/** Lobby (host): how hums are judged and who the fixed judge is (ADR-015). */
export function JudgeControls({
  s,
  setJudge,
  big = false,
}: {
  s: PublicRoomState;
  setJudge: (mode: JudgeMode, playerId?: string | null) => Promise<SimpleAck>;
  big?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const { judgeMode, judgeId } = s.settings;
  const send = async (mode: JudgeMode, playerId: string | null = null) => {
    setError(null);
    try {
      const ack = await setJudge(mode, playerId);
      if (!ack.ok) setError(ack.message);
    } catch {
      setError(copy.errors.generic);
    }
  };
  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl bg-noche-2/80 p-4">
      <legend className="sr-only">{copy.judge.title}</legend>
      <div>
        <p className={`font-display font-bold ${big ? 'text-2xl' : 'text-lg'}`}>
          {copy.judge.title}
        </p>
        <p className="text-sm text-niebla">{copy.judge.hint}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MODES.map(([mode, label, hint]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={judgeMode === mode}
            title={hint}
            onClick={() => void send(mode, mode === 'fixed' ? judgeId : null)}
            className={`rounded-xl px-2 py-2 font-display font-bold ${
              judgeMode === mode ? 'bg-violeta text-white' : 'bg-noche-3 text-niebla'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {judgeMode === 'fixed' && (
        <div className="flex flex-col gap-2">
          <p className="text-niebla">{copy.judge.pick}</p>
          <div className="flex flex-wrap gap-2">
            {s.players.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={judgeId === p.id}
                onClick={() => void send('fixed', p.id)}
                className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 font-bold ${
                  judgeId === p.id ? 'bg-lima text-noche' : 'bg-noche-3'
                }`}
              >
                <Avatar avatar={p.avatar} size="sm" dim={!p.connected} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}
    </fieldset>
  );
}

/** The start button stays blocked until a fixed judge is picked and connected. */
export function judgeBlocker(s: PublicRoomState): string | null {
  const { judgeMode, judgeId } = s.settings;
  if (judgeMode !== 'fixed') return null;
  const judge = s.players.find((p) => p.id === judgeId);
  return judge?.connected ? null : copy.judge.needJudge;
}
