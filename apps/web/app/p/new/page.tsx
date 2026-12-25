'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { JudgeMode, TrackCandidate } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { createRoom } from '@/lib/game/createRoom';
import { ResolverPanel } from '@/components/music/ResolverPanel';
import { Button } from '@/components/ui/Button';
import { Toggle } from '@/components/ui/Toggle';

const ANSWER_TIMES = [10000, 15000, 20000, 30000];
const JUDGE_MODES: Array<[JudgeMode, string, string]> = [
  ['none', copy.judge.none, copy.judge.noneHint],
  ['rotate', copy.judge.rotate, copy.judge.rotateHint],
  ['fixed', copy.judge.fixed, copy.judge.fixedPickLater],
];

export default function NewMatch() {
  const router = useRouter();
  const [tracks, setTracks] = useState<TrackCandidate[]>([]);
  const [songCount, setSongCount] = useState(10);
  const [progressive, setProgressive] = useState(true);
  const [speedBonus, setSpeedBonus] = useState(false);
  const [penalty, setPenalty] = useState(false);
  const [ownLocked, setOwnLocked] = useState(true);
  const [answerTimeMs, setAnswerTimeMs] = useState(15000);
  const [judgeMode, setJudgeMode] = useState<JudgeMode>('rotate');
  const [where, setWhere] = useState<'screen' | 'player'>('screen');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!tracks.length) return setError(copy.create.needSongs);
    setBusy(true);
    setError(null);
    const ack = await createRoom(
      tracks.map((t) => t.deezerId),
      {
        mode: 'screen',
        songCount,
        progressiveSnippets: progressive,
        speedBonus,
        wrongPenalty: penalty ? 1 : 0,
        ownSongsLocked: ownLocked,
        answerTimeMs,
        judgeMode,
      },
    );
    if (!ack.ok) {
      setBusy(false);
      return setError(ack.message || copy.errors.generic);
    }
    router.push(where === 'screen' ? `/p/${ack.code}/screen` : `/p/${ack.code}`);
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-8">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-display text-2xl font-extrabold">
          La<span className="text-rosa">Saco</span>
        </Link>
      </header>
      <h1 className="font-display text-5xl font-extrabold leading-none">{copy.create.title}</h1>

      <ResolverPanel onChange={setTracks} />

      <section className="flex flex-col gap-3">
        <label className="flex flex-col gap-2 rounded-2xl bg-noche-2 px-4 py-3">
          <span className="flex justify-between">
            <span>{copy.create.songs}</span>
            <span className="font-display text-xl font-bold tabular-nums">{songCount}</span>
          </span>
          <input
            type="range"
            min={3}
            max={50}
            value={songCount}
            onChange={(e) => setSongCount(Number(e.target.value))}
            className="accent-violeta"
          />
        </label>
        <Toggle label={copy.create.progressive} checked={progressive} onChange={setProgressive} />
        <Toggle label={copy.create.speedBonus} checked={speedBonus} onChange={setSpeedBonus} />
        <Toggle label={copy.create.penalty} checked={penalty} onChange={setPenalty} />
        <Toggle label={copy.create.ownLocked} checked={ownLocked} onChange={setOwnLocked} />
        <fieldset className="flex flex-col gap-2 rounded-2xl bg-noche-2 px-4 py-3">
          <legend className="sr-only">{copy.create.answerTime}</legend>
          <span aria-hidden>{copy.create.answerTime}</span>
          <div className="flex gap-2">
            {ANSWER_TIMES.map((ms) => (
              <button
                key={ms}
                type="button"
                aria-pressed={answerTimeMs === ms}
                onClick={() => setAnswerTimeMs(ms)}
                className={`flex-1 rounded-xl py-2 font-display font-bold ${
                  answerTimeMs === ms ? 'bg-violeta text-white' : 'bg-noche-3 text-niebla'
                }`}
              >
                {copy.create.seconds(ms / 1000)}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2 rounded-2xl bg-noche-2 px-4 py-3">
          <legend className="sr-only">{copy.judge.title}</legend>
          <span aria-hidden>{copy.judge.title}</span>
          <div className="grid grid-cols-3 gap-2">
            {JUDGE_MODES.map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={judgeMode === mode}
                onClick={() => setJudgeMode(mode)}
                className={`rounded-xl py-2 font-display font-bold ${
                  judgeMode === mode ? 'bg-violeta text-white' : 'bg-noche-3 text-niebla'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-sm text-niebla">
            {JUDGE_MODES.find(([mode]) => mode === judgeMode)?.[2]}
          </p>
        </fieldset>
      </section>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-display text-2xl font-bold">{copy.create.where}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['screen', '📺', copy.create.hereScreen],
              ['player', '📱', copy.create.herePlayer],
            ] as const
          ).map(([value, icon, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={where === value}
              onClick={() => setWhere(value)}
              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-lg font-bold transition ${
                where === value
                  ? 'border-violeta-claro bg-violeta/25'
                  : 'border-transparent bg-noche-2'
              }`}
            >
              <span className="text-3xl" aria-hidden>
                {icon}
              </span>
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-niebla">{copy.create.remote}</p>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-rojo/15 px-4 py-3 text-rojo">
          {error}
        </p>
      )}
      <Button
        onClick={() => void submit()}
        disabled={busy || !tracks.length}
        className="min-h-16 text-2xl"
      >
        {busy ? copy.create.creating : copy.create.submit}
      </Button>
    </main>
  );
}
