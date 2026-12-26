'use client';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { JudgeMode, TrackCandidate } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { createRoom } from '@/lib/game/createRoom';
import { ResolverPanel } from '@/components/music/ResolverPanel';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { Segmented } from '@/components/ui/Segmented';
import { Toggle } from '@/components/ui/Toggle';

const ANSWER_TIMES = [10000, 15000, 20000, 30000];
const JUDGE_MODES: Array<{ value: JudgeMode; label: string; hint: string }> = [
  { value: 'none', label: copy.judge.none, hint: copy.judge.noneHint },
  { value: 'rotate', label: copy.judge.rotate, hint: copy.judge.rotateHint },
  { value: 'fixed', label: copy.judge.fixed, hint: copy.judge.fixedPickLater },
];

function Block({
  title,
  hint,
  children,
  delay = 0,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  delay?: number;
}) {
  return (
    <section className="rise flex flex-col gap-4" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {hint && <p className="text-niebla">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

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

  const fill = ((songCount - 3) / (50 - 3)) * 100;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-5 pb-36 pt-8">
      <header className="flex flex-col gap-6">
        <Logo href="/" />
        <h1 className="font-display text-5xl font-extrabold leading-none tracking-tight">
          {copy.create.title}
        </h1>
      </header>

      <Block title={copy.resolver.label} hint={copy.create.songsHint}>
        <ResolverPanel onChange={setTracks} />
      </Block>

      <Block title={copy.create.rules} delay={60}>
        <div className="surface flex flex-col divide-y divide-white/6 rounded-3xl">
          <label className="flex flex-col gap-3 px-4 py-4">
            <span className="flex items-baseline justify-between">
              <span>{copy.create.songs}</span>
              <span className="font-display text-3xl font-extrabold tabular-nums">
                {songCount}
              </span>
            </span>
            <input
              type="range"
              min={3}
              max={50}
              value={songCount}
              onChange={(e) => setSongCount(Number(e.target.value))}
              className="range"
              style={{ ['--fill' as string]: `${fill}%` }}
            />
          </label>
          <Toggle label={copy.create.progressive} checked={progressive} onChange={setProgressive} />
          <Toggle label={copy.create.speedBonus} checked={speedBonus} onChange={setSpeedBonus} />
          <Toggle label={copy.create.penalty} checked={penalty} onChange={setPenalty} />
          <Toggle label={copy.create.ownLocked} checked={ownLocked} onChange={setOwnLocked} />
          <div className="flex flex-col gap-3 px-4 py-4">
            <span>{copy.create.answerTime}</span>
            <Segmented
              label={copy.create.answerTime}
              value={answerTimeMs}
              onChange={setAnswerTimeMs}
              options={ANSWER_TIMES.map((ms) => ({
                value: ms,
                label: copy.create.seconds(ms / 1000),
              }))}
            />
          </div>
        </div>
      </Block>

      <Block title={copy.judge.title} hint={copy.judge.hint} delay={120}>
        <Segmented
          label={copy.judge.title}
          value={judgeMode}
          onChange={setJudgeMode}
          options={JUDGE_MODES}
        />
        <p className="text-sm text-niebla" aria-live="polite">
          {JUDGE_MODES.find((m) => m.value === judgeMode)?.hint}
        </p>
      </Block>

      <Block title={copy.create.where} hint={copy.create.remote} delay={180}>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['screen', '📺', copy.create.hereScreen, copy.create.hereScreenHint],
              ['player', '📱', copy.create.herePlayer, copy.create.herePlayerHint],
            ] as const
          ).map(([value, icon, label, hint]) => (
            <button
              key={value}
              type="button"
              aria-pressed={where === value}
              onClick={() => setWhere(value)}
              className={`pressable flex items-start gap-4 rounded-3xl border-2 p-4 text-left ${
                where === value
                  ? 'border-violeta-claro bg-violeta/20 shadow-[0_10px_30px_-14px_rgb(124_58_237/0.9)]'
                  : 'surface border-transparent'
              }`}
            >
              <span className="text-4xl" aria-hidden>
                {icon}
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-display text-lg font-bold">{label}</span>
                <span className="text-sm text-niebla">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      </Block>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-white/6 bg-noche/85 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {error && (
            <p role="alert" className="rounded-xl bg-rojo/15 px-4 py-2 text-rojo">
              {error}
            </p>
          )}
          <div className="flex items-center gap-4">
            <p className="hidden shrink-0 text-niebla sm:block" aria-live="polite">
              {tracks.length ? copy.lobby.songs(tracks.length) : copy.create.needSongs}
            </p>
            <Button
              onClick={() => void submit()}
              disabled={busy || !tracks.length}
              className="min-h-16 w-full text-2xl"
            >
              {busy ? copy.create.creating : copy.create.submit}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
