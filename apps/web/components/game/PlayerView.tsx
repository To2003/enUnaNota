'use client';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { PublicPlayer, PublicRoomState, VoteValue } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { contenders, me as selectMe, useGame } from '@/lib/game/store';
import { confetti } from '@/lib/confetti';
import { useMomentFlash } from '@/lib/game/useMomentFlash';
import { useRoundDeltas } from '@/lib/game/useRoundDeltas';
import { useServerNow } from '@/lib/game/useServerNow';
import type { useRoom } from '@/lib/game/useRoom';
import { Button } from '@/components/ui/Button';
import { CodeTiles } from '@/components/ui/CodeTiles';
import { Avatar } from './Avatar';
import { Buzzer, type BuzzerState } from './Buzzer';
import { Countdown } from './Countdown';
import { HostControls } from './HostControls';
import { JudgeControls, judgeBlocker } from './JudgeControls';
import { JudgeDecision, JudgePanel, hostMustJudge } from './JudgePanel';
import { AddSongs, PlayerList, ScreenLink } from './Lobby';
import { Podium } from './Podium';
import { ReadyButton } from './ReadyBar';
import { RevealCard } from './RevealCard';
import { TrackCard } from './TrackCard';
import { RematchButton, StartControls } from './StartControls';
import { Standings } from './Standings';
import { VoteBars } from './VoteBars';

type Actions = ReturnType<typeof useRoom>['actions'];

const lockText = {
  wrong: copy.game.lockedWrong,
  own: copy.game.lockedOwn,
  spam: copy.game.lockedSpam,
  hum_fake: copy.game.lockedHumFake,
  judge: copy.game.lockedJudge,
} as const;

const JUDGE_SEES = new Set([
  'ROUND_INTRO',
  'SNIPPET_PLAYING',
  'BUZZ_WAIT',
  'BUZZ_RESOLVING',
  'ANSWERING',
  'VOTING',
]);

function nameOf(s: PublicRoomState, id: string | null | undefined): PublicPlayer | undefined {
  return s.players.find((p) => p.id === id);
}

export function PlayerView({ actions }: { actions: Actions }) {
  const s = useGame((g) => g.snapshot);
  const isHost = useGame((g) => g.isHost);
  const myVote = useGame((g) => g.myVote);
  const meP = useGame(selectMe);
  const error = useGame((g) => g.error);
  const flash = useMomentFlash(3000);
  const deltas = useRoundDeltas(s);
  if (!s || !meP) return null;

  const wrongFlash =
    flash?.type === 'answer:typed_result' && flash.payload.verdict === 'wrong'
      ? flash.payload
      : null;
  const fakeFlash =
    flash?.type === 'vote:result' && flash.payload.kind === 'hum_confirm' && !flash.payload.approved
      ? flash.payload
      : null;
  const playing = s.phase !== 'LOBBY' && s.phase !== 'GAME_OVER';

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-3">
      <header className="flex items-center justify-between gap-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar avatar={meP.avatar} size="sm" />
          <span className="truncate font-bold">{meP.name}</span>
        </div>
        <div className="flex items-center gap-3 text-niebla">
          {playing && s.round > 0 && (
            <span className="font-display font-bold tabular-nums">
              {s.round}/{s.totalRounds}
            </span>
          )}
          <ScorePill score={meP.score} />
        </div>
      </header>

      {isHost && (
        <HostControls phase={s.phase} host={actions.host} className="mb-2 justify-center" />
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-6 py-4">
        <Phase s={s} meP={meP} actions={actions} isHost={isHost} myVote={myVote} deltas={deltas} />
      </div>

      <div aria-live="assertive" className="min-h-6 text-center">
        {wrongFlash && (
          <p className="rounded-xl bg-rojo/15 px-3 py-2 text-rojo">
            {copy.game.wrongAnswer(nameOf(s, wrongFlash.playerId)?.name ?? '', wrongFlash.text)}
          </p>
        )}
        {fakeFlash && (
          <p className="rounded-xl bg-rojo/15 px-3 py-2 text-rojo">
            {copy.game.humFake(nameOf(s, fakeFlash.subjectId)?.name ?? '')}
          </p>
        )}
        {error && !wrongFlash && !fakeFlash && error.code !== 'UNKNOWN' && (
          <p className="text-sm text-niebla">{error.message}</p>
        )}
      </div>
    </main>
  );
}

/** Your score, with a little bump and a floating +N every time it changes. */
function ScorePill({ score }: { score: number }) {
  const prev = useRef(score);
  const [bump, setBump] = useState<{ id: number; delta: number } | null>(null);
  useEffect(() => {
    const delta = score - prev.current;
    prev.current = score;
    if (!delta) return;
    setBump({ id: score * 1000 + delta, delta });
    const t = setTimeout(() => setBump(null), 1500);
    return () => clearTimeout(t);
  }, [score]);
  const tone = !bump ? 'text-humo' : bump.delta > 0 ? 'text-lima' : 'text-rojo';
  return (
    <span className="relative">
      <motion.span
        key={bump?.id ?? 'idle'}
        initial={bump ? { scale: 1.35 } : false}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', duration: 0.45, bounce: 0.45 }}
        className={`surface-raised inline-grid min-w-12 place-items-center rounded-full px-3 py-0.5 font-display text-2xl font-extrabold tabular-nums transition-colors duration-700 ${tone}`}
      >
        {score}
      </motion.span>
      <AnimatePresence>
        {bump && (
          <motion.span
            key={bump.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: [0, 1, 1, 0], y: -26 }}
            transition={{ duration: 1.4, ease: 'easeOut' }}
            className={`absolute right-1 top-0 font-display text-lg font-extrabold ${tone}`}
            aria-hidden
          >
            {bump.delta > 0 ? `+${bump.delta}` : bump.delta}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

function Phase({
  s,
  meP,
  actions,
  isHost,
  myVote,
  deltas,
}: {
  s: PublicRoomState;
  meP: PublicPlayer;
  actions: Actions;
  isHost: boolean;
  myVote: VoteValue | null;
  deltas: Record<string, number>;
}) {
  // ADR-015: the judge follows the round from their own panel instead of the buzzer.
  if (s.judgeId === meP.id && JUDGE_SEES.has(s.phase)) {
    return (
      <div className="flex w-full flex-col items-center gap-5">
        {s.phase === 'VOTING' && s.vote && (
          <>
            <p className="text-center font-bold text-niebla">{copy.judge.waitingJudge}</p>
            <VoteBars
              yes={s.vote.yes}
              no={s.vote.no}
              unsure={s.vote.unsure}
              eligible={s.vote.eligibleIds.length}
            />
          </>
        )}
        <JudgePanel s={s} />
      </div>
    );
  }
  switch (s.phase) {
    case 'LOBBY':
      return <PlayerLobby s={s} meP={meP} actions={actions} isHost={isHost} />;
    case 'ROUND_INTRO':
    case 'SNIPPET_PLAYING':
    case 'BUZZ_WAIT':
    case 'BUZZ_RESOLVING':
      return <BuzzPhase s={s} meP={meP} onBuzz={actions.buzz} />;
    case 'ANSWERING':
      return s.buzzWinnerId === meP.id ? (
        <AnswerForm s={s} actions={actions} />
      ) : (
        <SomeoneBuzzed s={s} />
      );
    case 'VOTING':
      return <VotePhase s={s} meP={meP} myVote={myVote} onVote={actions.vote} />;
    case 'JUDGING': {
      if (s.judgeId === meP.id)
        return (
          <div className="flex w-full flex-col items-center gap-6">
            <JudgeDecision s={s} onVerdict={actions.judgeVerdict} />
            <JudgePanel s={s} />
          </div>
        );
      if (hostMustJudge(s, isHost, meP.id))
        return <JudgeDecision s={s} onVerdict={actions.judgeVerdict} asHost />;
      const judge = nameOf(s, s.judgeId);
      return (
        <div className="flex flex-col items-center gap-4 text-center">
          {judge && <Avatar avatar={judge.avatar} size="xl" />}
          <p className="font-display text-3xl font-extrabold">
            {copy.judge.listening(judge?.name ?? '')}
          </p>
        </div>
      );
    }
    case 'REVEAL':
      return s.reveal ? (
        <div className="flex w-full flex-col items-center gap-8">
          <CelebrateIf when={s.reveal.winnerId === meP.id} id={`r${s.round}`} />
          <RevealCard reveal={s.reveal} players={s.players} level={s.level} />
          <ReadyButton s={s} meP={meP} onReady={actions.ready} />
        </div>
      ) : null;
    case 'SCOREBOARD':
      return (
        <div className="flex w-full flex-col gap-4">
          <h2 className="font-display text-3xl font-extrabold">{copy.game.scoreboard}</h2>
          <Standings players={contenders(s)} highlightId={meP.id} deltas={deltas} />
          <p className="text-center text-niebla">{copy.game.nextSong}</p>
        </div>
      );
    case 'PAUSED':
      return (
        <div className="text-center">
          <p className="font-display text-4xl font-extrabold">{copy.game.paused}</p>
          {!isHost && <p className="mt-2 text-niebla">{copy.game.pausedHint}</p>}
        </div>
      );
    case 'GAME_OVER':
      return (
        <div className="flex w-full flex-col gap-8">
          {s.standings && <Podium standings={s.standings} meId={meP.id} />}
          <Standings
            players={contenders(s)}
            highlightId={meP.id}
            order={s.standings?.map((x) => x.playerId)}
          />
          {isHost ? (
            <RematchButton rematch={actions.host.rematch} />
          ) : (
            <p className="text-center text-niebla">{copy.game.rematchWait}</p>
          )}
          <Link
            href="/p/new"
            className="pressable surface-raised inline-flex min-h-12 items-center justify-center rounded-2xl font-display text-lg font-bold text-humo"
          >
            {copy.game.playAgain}
          </Link>
        </div>
      );
  }
}

function PlayerLobby({
  s,
  meP,
  actions,
  isHost,
}: {
  s: PublicRoomState;
  meP: PublicPlayer;
  actions: Actions;
  isHost: boolean;
}) {
  const blocker = s.screens.connected === 0 ? copy.lobby.needScreen : judgeBlocker(s);
  return (
    <div className="flex w-full flex-col gap-5">
      <div className="rise flex flex-col items-center gap-3 text-center">
        <CodeTiles code={s.code} size="sm" />
        <h1 className="font-display text-3xl font-extrabold leading-tight text-balance">
          {isHost ? copy.lobby.players(s.players.length) : copy.lobby.waitingHost}
        </h1>
        <p className="surface rounded-full px-3 py-1 text-sm text-niebla">
          {copy.lobby.songs(s.trackCount)}
        </p>
      </div>
      <PlayerList
        snapshot={s}
        meId={meP.id}
        onKick={
          isHost
            ? (id, name) => {
                if (window.confirm(copy.host.kickConfirm(name))) actions.host.kick(id);
              }
            : undefined
        }
      />
      <AddSongs
        onAdd={async (ids) => {
          try {
            const ack = await actions.addTracks(ids);
            return ack.ok ? { ok: true } : { ok: false, message: ack.message };
          } catch {
            return { ok: false };
          }
        }}
      />
      {isHost && (
        <div className="flex flex-col gap-3">
          {s.screens.connected === 0 && <ScreenLink code={s.code} />}
          <JudgeControls s={s} setJudge={actions.host.setJudge} />
          <StartControls s={s} start={actions.host.start} blocker={blocker} />
        </div>
      )}
    </div>
  );
}

function BuzzPhase({
  s,
  meP,
  onBuzz,
}: {
  s: PublicRoomState;
  meP: PublicPlayer;
  onBuzz: () => void;
}) {
  const now = useServerNow(50);
  const key = `${s.round}-${s.level}`;
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const snippetLive = s.phase === 'SNIPPET_PLAYING' && !!s.snippet && now >= s.snippet.startAt;
  let state: BuzzerState = 'waiting';
  if (meP.lockedReason) state = 'locked';
  else if (s.buzzWinnerId === meP.id) state = 'won';
  else if (pressedKey === key && s.phase !== 'ROUND_INTRO') state = 'pressed';
  else if (snippetLive || s.phase === 'BUZZ_WAIT') state = 'ready';

  const press = () => {
    if (state !== 'ready') return;
    setPressedKey(key);
    onBuzz();
  };
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      pressRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="font-display text-lg font-bold text-niebla">
        {s.phase === 'ROUND_INTRO'
          ? copy.game.round(s.round, s.totalRounds)
          : copy.game.level(s.level + 1)}
      </p>
      <Buzzer
        state={state}
        reason={meP.lockedReason ? lockText[meP.lockedReason] : undefined}
        onPress={press}
      />
    </div>
  );
}

/** Confetti once per id when `when` is true (your correct answer, winning the toque…). */
function CelebrateIf({ when, id, count = 140 }: { when: boolean; id: string; count?: number }) {
  useEffect(() => {
    if (!when) return;
    navigator.vibrate?.([30, 50, 80]);
    confetti({ y: 0.3, count });
  }, [when, id, count]);
  return null;
}

function SomeoneBuzzed({ s }: { s: PublicRoomState }) {
  const winner = nameOf(s, s.buzzWinnerId);
  return (
    <div className="pop-in flex flex-col items-center gap-4 text-center">
      {winner && <Avatar avatar={winner.avatar} size="xl" />}
      <p className="font-display text-4xl font-extrabold">
        {copy.game.buzzedBy(winner?.name ?? '')}
      </p>
      <Countdown deadlineAt={s.deadlineAt} totalMs={s.settings.answerTimeMs} />
    </div>
  );
}

function AnswerForm({ s, actions }: { s: PublicRoomState; actions: Actions }) {
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const { allowTyping, allowHumming } = s.settings;
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <CelebrateIf when id={`w${s.round}-${s.level}`} count={70} />
      <div className="pop-in flex items-center gap-4">
        <p className="font-display text-3xl font-extrabold text-lima">{copy.game.youWon}</p>
        <Countdown deadlineAt={s.deadlineAt} totalMs={s.settings.answerTimeMs} size={56} />
      </div>
      {allowTyping && (
        <form
          className="flex w-full flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t || sent) return;
            setSent(true);
            actions.typed(t);
          }}
        >
          <input
            autoFocus
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
            placeholder={copy.game.answerPlaceholder}
            aria-label={copy.game.answerPlaceholder}
            enterKeyHint="send"
            autoComplete="off"
            className="surface-sunken min-h-16 w-full rounded-2xl !border-2 !border-lima/60 px-4 text-2xl outline-none transition-colors focus:!border-lima focus:shadow-[0_0_0_4px_rgb(163_230_53/0.15)]"
          />
          <Button type="submit" disabled={!text.trim() || sent} className="min-h-14 text-xl">
            {sent ? copy.game.waitOthers : copy.game.send}
          </Button>
        </form>
      )}
      {allowHumming && (
        <Button
          variant="secondary"
          disabled={sent}
          onClick={() => {
            setSent(true);
            actions.hum();
          }}
          className="w-full"
        >
          {copy.game.hum}
        </Button>
      )}
    </div>
  );
}

function VotePhase({
  s,
  meP,
  myVote,
  onVote,
}: {
  s: PublicRoomState;
  meP: PublicPlayer;
  myVote: VoteValue | null;
  onVote: (v: VoteValue) => void;
}) {
  const vote = s.vote;
  const canVote = !!vote && vote.eligibleIds.includes(meP.id) && !myVote;
  // ADR-015: with a judge there is a "No sé" that hands the decision to them.
  const judged = !!s.judgeId;
  const onVoteRef = useRef(onVote);
  useEffect(() => {
    onVoteRef.current = onVote;
  });
  useEffect(() => {
    if (!canVote) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') onVoteRef.current('yes');
      if (e.key === '2') onVoteRef.current('no');
      if (e.key === '3' && judged) onVoteRef.current('unsure');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canVote, judged]);
  if (!vote) return null;
  const subject = nameOf(s, vote.subjectId);
  const mine = vote.subjectId === meP.id;
  const question =
    vote.kind === 'hum'
      ? mine
        ? copy.game.youHum
        : copy.game.humming(subject?.name ?? '')
      : vote.kind === 'hum_confirm'
        ? mine
          ? copy.game.youHumConfirm
          : copy.game.humConfirm(subject?.name ?? '')
        : mine
          ? copy.game.youDoubtful
          : copy.game.doubtful(subject?.name ?? '', vote.typedText ?? '');

  return (
    <div className="rise flex w-full flex-col items-center gap-6 text-center">
      {subject && <Avatar avatar={subject.avatar} size="lg" />}
      <p className="font-display text-2xl font-bold leading-snug">{question}</p>
      {vote.answer && <TrackCard track={vote.answer} />}
      {canVote ? (
        <div className={`grid w-full gap-3 ${judged ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <button
            type="button"
            onClick={() => onVote('yes')}
            className="pressable min-h-28 rounded-3xl bg-lima font-display text-2xl font-extrabold text-noche shadow-[0_6px_0_#4d7c0f] active:translate-y-1 active:shadow-[0_2px_0_#4d7c0f]"
          >
            {copy.game.voteYes}
          </button>
          {judged && (
            <button
              type="button"
              onClick={() => onVote('unsure')}
              className="pressable min-h-28 rounded-3xl bg-noche-3 font-display text-2xl font-extrabold text-humo shadow-[0_6px_0_#1e1b4b] active:translate-y-1 active:shadow-[0_2px_0_#1e1b4b]"
            >
              {copy.game.voteUnsure}
            </button>
          )}
          <button
            type="button"
            onClick={() => onVote('no')}
            className="pressable min-h-28 rounded-3xl bg-rojo font-display text-2xl font-extrabold text-white shadow-[0_6px_0_#9f1239] active:translate-y-1 active:shadow-[0_2px_0_#9f1239]"
          >
            {copy.game.voteNo}
          </button>
        </div>
      ) : (
        <>
          {myVote && <p className="text-niebla">{copy.game.voted}</p>}
          <VoteBars
            yes={vote.yes}
            no={vote.no}
            {...(judged ? { unsure: vote.unsure } : {})}
            eligible={vote.eligibleIds.length}
          />
        </>
      )}
      <Countdown deadlineAt={vote.deadlineAt} totalMs={s.settings.voteTimeMs} size={56} />
    </div>
  );
}
