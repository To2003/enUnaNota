'use client';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { PublicPlayer, PublicRoomState } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { audio } from '@/lib/audio/engine';
import { contenders, useGame } from '@/lib/game/store';
import { confetti } from '@/lib/confetti';
import { useMomentFlash } from '@/lib/game/useMomentFlash';
import { useRoundDeltas } from '@/lib/game/useRoundDeltas';
import type { useRoom } from '@/lib/game/useRoom';
import { CodeTiles } from '@/components/ui/CodeTiles';
import { IdleEq } from '@/components/ui/IdleEq';
import { Logo } from '@/components/ui/Logo';
import { Avatar } from './Avatar';
import { Countdown } from './Countdown';
import { HostControls } from './HostControls';
import { JudgeControls, judgeBlocker } from './JudgeControls';
import { JudgeDecision, hostMustJudge } from './JudgePanel';
import { LevelPills } from './LevelPills';
import { Podium } from './Podium';
import { QrCode } from './QrCode';
import { ReadyBar } from './ReadyBar';
import { RevealCard } from './RevealCard';
import { TrackCard } from './TrackCard';
import { RematchButton, StartControls } from './StartControls';
import { Standings } from './Standings';
import { Visualizer } from './Visualizer';
import { VoteBars } from './VoteBars';

type Actions = ReturnType<typeof useRoom>['actions'];

function player(s: PublicRoomState, id: string | null | undefined): PublicPlayer | undefined {
  return s.players.find((p) => p.id === id);
}

/** Synthesized SFX on the screen only (the screen is where the sound lives). */
function useScreenSfx() {
  const moment = useGame((g) => g.moment);
  useEffect(() => {
    if (!moment) return;
    if (moment.type === 'buzz:won') audio.sfx('buzz');
    if (moment.type === 'answer:typed_result') {
      if (moment.payload.verdict === 'correct') audio.sfx('correct');
      if (moment.payload.verdict === 'wrong') audio.sfx('wrong');
    }
    if (moment.type === 'vote:result') audio.sfx(moment.payload.approved ? 'correct' : 'wrong');
  }, [moment]);
  const phase = useGame((g) => g.snapshot?.phase);
  useEffect(() => {
    if (phase === 'GAME_OVER') audio.sfx('podium');
  }, [phase]);
}

export function ScreenView({ actions }: { actions: Actions }) {
  const s = useGame((g) => g.snapshot);
  const isHost = useGame((g) => g.isHost);
  const flash = useMomentFlash(3200);
  const deltas = useRoundDeltas(s);
  useScreenSfx();
  if (!s) return null;
  const wrongFlash =
    flash?.type === 'answer:typed_result' && flash.payload.verdict === 'wrong'
      ? flash.payload
      : null;
  const voteFlash = flash?.type === 'vote:result' ? flash.payload : null;
  const fakeHum = voteFlash?.kind === 'hum_confirm' && !voteFlash.approved;

  return (
    <main className="relative flex min-h-dvh flex-col px-8 py-6 md:px-14">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-6 font-display text-2xl font-bold text-niebla">
          {s.judgeId && (
            <span className="text-violeta-claro">
              {copy.judge.is(player(s, s.judgeId)?.name ?? '')}
            </span>
          )}
          {s.phase !== 'LOBBY' && s.round > 0 && (
            <span className="tabular-nums">{copy.game.round(s.round, s.totalRounds)}</span>
          )}
          {s.phase !== 'LOBBY' && <span className="tracking-[0.2em] text-humo">{s.code}</span>}
        </div>
      </header>

      <section className="flex flex-1 items-center justify-center py-6">
        <Stage s={s} isHost={isHost} actions={actions} deltas={deltas} />
      </section>

      <div
        className="pointer-events-none fixed inset-x-0 bottom-24 flex justify-center px-6"
        aria-live="assertive"
      >
        <AnimatePresence>
          {(wrongFlash || voteFlash) && (
            <motion.p
              key={flash?.id}
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`rounded-3xl px-8 py-4 font-display text-4xl font-extrabold ${
                voteFlash?.approved ? 'bg-lima text-noche' : 'bg-rojo text-white'
              }`}
            >
              {wrongFlash
                ? copy.game.wrongAnswer(player(s, wrongFlash.playerId)?.name ?? '', wrongFlash.text)
                : fakeHum
                  ? copy.game.humFake(player(s, voteFlash.subjectId)?.name ?? '')
                  : voteFlash?.decidedBy === 'judge'
                    ? voteFlash.approved
                      ? copy.judge.saidYes
                      : copy.judge.saidNo
                    : voteFlash?.approved
                      ? copy.game.approved
                      : copy.game.rejected}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {isHost && <HostControls phase={s.phase} host={actions.host} className="justify-end" />}
    </main>
  );
}

function ScreenConfetti({ when, id }: { when: boolean; id: string }) {
  useEffect(() => {
    if (!when) return;
    const t = setTimeout(() => {
      confetti({ x: 0.3, y: 0.55, count: 160, spread: 0.8 });
      confetti({ x: 0.7, y: 0.55, count: 160, spread: 0.8 });
    }, 350);
    return () => clearTimeout(t);
  }, [when, id]);
  return null;
}

function Stage({
  s,
  isHost,
  actions,
  deltas,
}: {
  s: PublicRoomState;
  isHost: boolean;
  actions: Actions;
  deltas: Record<string, number>;
}) {
  switch (s.phase) {
    case 'LOBBY':
      return <ScreenLobby s={s} isHost={isHost} actions={actions} />;
    case 'ROUND_INTRO':
      return (
        <motion.div
          key={`intro-${s.round}`}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
          className="text-center"
        >
          <p className="font-display text-3xl font-bold text-niebla">{copy.game.nextSong}</p>
          <h1 className="font-display text-[10rem] font-extrabold leading-none tabular-nums">
            {s.round}
            <span className="text-5xl text-niebla">/{s.totalRounds}</span>
          </h1>
        </motion.div>
      );
    case 'SNIPPET_PLAYING':
    case 'BUZZ_WAIT':
      return (
        <div className="flex w-full max-w-6xl flex-col items-center gap-10">
          <LevelPills levelsMs={s.settings.snippetLevelsMs} level={s.level} big />
          <Visualizer className="h-[min(42vh,26rem)] w-full" />
          <p
            className={`font-display text-5xl font-extrabold ${
              s.phase === 'BUZZ_WAIT' ? 'text-rosa' : 'text-niebla'
            }`}
          >
            {s.phase === 'BUZZ_WAIT' ? `${copy.game.buzz} ¿Quién la tiene?` : copy.game.listening}
          </p>
        </div>
      );
    case 'BUZZ_RESOLVING':
    case 'ANSWERING': {
      const w = player(s, s.buzzWinnerId);
      return (
        <motion.div
          key={`buzz-${s.round}-${s.buzzWinnerId}`}
          initial={{ scale: 1.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', duration: 0.45, bounce: 0.35 }}
          className="flex flex-col items-center gap-8 text-center"
        >
          <span key={`f-${s.round}-${s.buzzWinnerId}`} className="slam-flash" aria-hidden />
          {w ? (
            <>
              <span className="relative">
                <span className="slam-ring" aria-hidden />
                <Avatar avatar={w.avatar} size="xl" />
              </span>
              <h1 className="font-display text-9xl font-extrabold leading-none tracking-tight [font-stretch:80%]">
                {copy.game.buzzedBy(w.name)}
              </h1>
            </>
          ) : (
            <h1 className="font-display text-7xl font-extrabold">{copy.game.buzz}</h1>
          )}
          {s.phase === 'ANSWERING' && (
            <Countdown deadlineAt={s.deadlineAt} totalMs={s.settings.answerTimeMs} size={120} />
          )}
        </motion.div>
      );
    }
    case 'VOTING': {
      const v = s.vote;
      if (!v) return null;
      const subject = player(s, v.subjectId);
      return (
        <div className="flex w-full max-w-4xl flex-col items-center gap-10 text-center">
          <div className="flex items-center gap-6">
            {subject && <Avatar avatar={subject.avatar} size="lg" />}
            <h1 className="font-display text-6xl font-extrabold leading-tight">
              {v.kind === 'hum'
                ? copy.game.humming(subject?.name ?? '')
                : v.kind === 'hum_confirm'
                  ? copy.game.humConfirm(subject?.name ?? '')
                  : copy.game.doubtful(subject?.name ?? '', v.typedText ?? '')}
            </h1>
          </div>
          {v.answer && <TrackCard track={v.answer} big />}
          <VoteBars
            yes={v.yes}
            no={v.no}
            {...(s.judgeId ? { unsure: v.unsure } : {})}
            eligible={v.eligibleIds.length}
            big
          />
          <Countdown deadlineAt={v.deadlineAt} totalMs={s.settings.voteTimeMs} size={100} />
        </div>
      );
    }
    case 'JUDGING': {
      const v = s.vote;
      if (!v) return null;
      if (hostMustJudge(s, isHost, null))
        return (
          <div className="w-full max-w-2xl">
            <JudgeDecision s={s} onVerdict={actions.judgeVerdict} asHost />
          </div>
        );
      const judge = player(s, s.judgeId);
      const subject = player(s, v.subjectId);
      return (
        <div className="flex flex-col items-center gap-8 text-center">
          {judge && <Avatar avatar={judge.avatar} size="xl" />}
          <h1 className="font-display text-7xl font-extrabold leading-tight">
            {copy.judge.listening(judge?.name ?? '')}
          </h1>
          <p className="text-3xl text-niebla">
            {v.kind === 'doubtful'
              ? copy.game.doubtful(subject?.name ?? '', v.typedText ?? '')
              : copy.game.humming(subject?.name ?? '')}
          </p>
        </div>
      );
    }
    case 'REVEAL':
      return s.reveal ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-6xl"
        >
          <ScreenConfetti when={!!s.reveal.winnerId} id={`r${s.round}`} />
          <RevealCard reveal={s.reveal} players={s.players} level={s.level} big />
          <div className="mt-12">
            <ReadyBar s={s} big />
          </div>
        </motion.div>
      ) : null;
    case 'SCOREBOARD':
      return (
        <div className="flex w-full max-w-3xl flex-col gap-6">
          <h1 className="font-display text-6xl font-extrabold">{copy.game.scoreboard}</h1>
          <Standings players={contenders(s)} big limit={8} deltas={deltas} />
        </div>
      );
    case 'PAUSED':
      return (
        <div className="text-center">
          <h1 className="font-display text-8xl font-extrabold">{copy.game.paused}</h1>
          <p className="mt-4 text-3xl text-niebla">{copy.game.pausedHint}</p>
        </div>
      );
    case 'GAME_OVER':
      return (
        <div className="flex w-full max-w-5xl flex-col items-center gap-12">
          {s.standings && <Podium standings={s.standings} big />}
          {isHost && <RematchButton rematch={actions.host.rematch} big />}
        </div>
      );
  }
}

function ScreenLobby({
  s,
  isHost,
  actions,
}: {
  s: PublicRoomState;
  isHost: boolean;
  actions: Actions;
}) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const connected = s.players.filter((p) => p.connected).length;
  const joinUrl = `${origin}/p/${s.code}`;
  // Empty seats invite people in and keep the grid from looking bare with few players.
  const seats = Math.max(0, (s.players.length < 6 ? 6 : 9) - s.players.length);
  return (
    <>
      <IdleEq className="fixed inset-x-0 bottom-0 opacity-20" />
      <div className="grid w-full max-w-7xl items-center gap-12 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)]">
        <div className="surface-raised rise @container flex flex-col items-center gap-6 rounded-[2.5rem] px-8 py-10">
          <p className="font-display text-3xl font-bold text-niebla">{copy.lobby.joinAt}</p>
          <CodeTiles code={s.code} />
          <div className="flex items-center gap-6">
            {origin && (
              <span className="rounded-3xl bg-humo p-3 shadow-[0_18px_40px_-16px_rgb(0_0_0/0.8)]">
                <QrCode value={joinUrl} size={180} />
              </span>
            )}
            <div className="flex flex-col gap-2">
              <p className="text-2xl text-niebla">{copy.lobby.scan}</p>
              <p className="text-xl font-bold">
                {origin.replace(/^https?:\/\//, '')}/p/{s.code}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 className="font-display text-5xl font-extrabold">
              {copy.lobby.players(s.players.length)}
            </h2>
            <span className="surface rounded-full px-4 py-1.5 text-2xl text-niebla">
              {copy.lobby.songs(s.trackCount)}
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {s.players.map((p) => (
                <motion.li
                  key={p.id}
                  layout
                  initial={{ opacity: 0, scale: 0.85, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
                  transition={{ type: 'spring', duration: 0.45, bounce: 0.3 }}
                  className="surface-raised flex items-center gap-3 rounded-2xl px-4 py-3"
                >
                  <Avatar avatar={p.avatar} size="md" dim={!p.connected} />
                  <span className="min-w-0 flex-1 truncate text-2xl font-bold">{p.name}</span>
                  {isHost && (
                    <button
                      type="button"
                      aria-label={`${copy.host.kick} a ${p.name}`}
                      onClick={() => {
                        if (window.confirm(copy.host.kickConfirm(p.name))) actions.host.kick(p.id);
                      }}
                      className="pressable grid size-9 shrink-0 place-items-center rounded-full text-xl text-niebla hover:bg-rojo/20 hover:text-rojo"
                    >
                      ×
                    </button>
                  )}
                </motion.li>
              ))}
              {Array.from({ length: seats }, (_, i) => (
                <motion.li
                  key={`seat-${i}`}
                  layout
                  aria-hidden
                  className="flex min-h-[4.5rem] items-center gap-3 rounded-2xl border-2 border-dashed border-white/8 px-4"
                >
                  <span className="seat-pulse size-12 rounded-full bg-white/5" />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {s.players.length === 0 && (
            <p className="text-2xl text-niebla">{copy.lobby.waitingHost}</p>
          )}
          {isHost && <JudgeControls s={s} setJudge={actions.host.setJudge} big />}
          {isHost && (
            <StartControls
              s={s}
              start={actions.host.start}
              blocker={connected < 1 ? copy.lobby.needPlayer : judgeBlocker(s)}
              big
            />
          )}
        </div>
      </div>
    </>
  );
}
