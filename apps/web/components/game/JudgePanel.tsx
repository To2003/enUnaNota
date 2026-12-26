'use client';
import { useEffect, useRef, useState } from 'react';
import type { PublicPlayer, PublicRoomState } from '@lasaco/shared';
import { copy } from '@/lib/copy/es-AR';
import { GAME_SERVER_URL } from '@/lib/env';
import { useGame } from '@/lib/game/store';
import { Button } from '@/components/ui/Button';
import { Avatar } from './Avatar';
import { TrackCard } from './TrackCard';

/**
 * Audio tokens are single-use: keep one download per url, so React re-running an effect (dev
 * Strict Mode, remounts) does not burn the token twice.
 */
const blobs = new Map<string, Promise<string>>();
function loadAudio(url: string): Promise<string> {
  let p = blobs.get(url);
  if (!p) {
    p = fetch(`${GAME_SERVER_URL}${url}`)
      .then((r) => {
        if (!r.ok) throw new Error(`audio ${r.status}`);
        return r.blob();
      })
      .then((b) => URL.createObjectURL(b));
    blobs.set(url, p);
  }
  return p;
}

function useJudgeAudio(audioUrl: string | undefined) {
  const [state, setState] = useState<{ url: string; src: string | null; failed: boolean } | null>(
    null,
  );
  useEffect(() => {
    if (!audioUrl) return;
    let alive = true;
    loadAudio(audioUrl).then(
      (src) => alive && setState({ url: audioUrl, src, failed: false }),
      () => alive && setState({ url: audioUrl, src: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [audioUrl]);
  if (!audioUrl) return { src: null, failed: true };
  if (state?.url !== audioUrl) return { src: null, failed: false };
  return state;
}

/** The judge's own view of the round (ADR-015): the song, covered by default, and its audio. */
export function JudgePanel({ s }: { s: PublicRoomState }) {
  const judgeTrack = useGame((g) => g.judgeTrack);
  const track = judgeTrack && judgeTrack.round === s.round ? judgeTrack : null;
  const [shownRound, setShownRound] = useState<number | null>(null);
  const shown = shownRound === s.round;
  const audio = useJudgeAudio(track?.audioUrl);
  const player = useRef<HTMLAudioElement>(null);

  return (
    <section className="flex w-full flex-col gap-4 rounded-3xl border-2 border-violeta/40 bg-noche-2/80 p-4">
      <p className="text-center font-display text-xl font-extrabold">{copy.judge.youAre}</p>
      {track ? (
        shown ? (
          <div className="flex flex-col gap-2">
            <TrackCard track={track.track} />
            <Button variant="ghost" onClick={() => setShownRound(null)}>
              {copy.judge.hide}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-3xl bg-noche-3 px-4 py-5">
            <p className="text-niebla">{copy.judge.hidden}</p>
            <Button variant="secondary" onClick={() => setShownRound(s.round)}>
              {copy.judge.show}
            </Button>
          </div>
        )
      ) : (
        <p className="text-center text-niebla">{copy.judge.loadingAudio}</p>
      )}
      {track && (
        <div className="flex flex-col gap-2">
          <p className="text-center text-sm text-niebla">{copy.judge.headphones}</p>
          {audio.src ? (
            <audio
              ref={player}
              controls
              src={audio.src}
              onLoadedMetadata={() => {
                if (player.current) player.current.volume = 0.5;
              }}
              className="w-full"
              aria-label={copy.judge.show}
            />
          ) : (
            <p className="text-center text-sm text-niebla">
              {audio.failed ? copy.judge.noAudio : copy.judge.loadingAudio}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** JUDGING on the judge's phone (or the host's, when the judge dropped). */
export function JudgeDecision({
  s,
  onVerdict,
  asHost = false,
}: {
  s: PublicRoomState;
  onVerdict: (v: 'yes' | 'no') => void;
  asHost?: boolean;
}) {
  const v = s.vote;
  if (!v) return null;
  const subject = s.players.find((p) => p.id === v.subjectId);
  const question =
    v.kind === 'doubtful'
      ? copy.judge.decideDoubtful(subject?.name ?? '', v.typedText ?? '')
      : copy.judge.decideHum(subject?.name ?? '');
  return (
    <div className="flex w-full flex-col items-center gap-5 text-center">
      {asHost && <p className="font-bold text-rosa">{copy.judge.gone}</p>}
      {subject && <Avatar avatar={subject.avatar} size="lg" />}
      <p className="font-display text-2xl font-bold leading-snug">{question}</p>
      <div className="grid w-full grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onVerdict('yes')}
          className="pressable min-h-24 rounded-3xl bg-lima font-display text-2xl font-extrabold text-noche shadow-[0_6px_0_#4d7c0f] active:translate-y-1 active:shadow-[0_2px_0_#4d7c0f]"
        >
          {copy.game.voteYes}
        </button>
        <button
          type="button"
          onClick={() => onVerdict('no')}
          className="pressable min-h-24 rounded-3xl bg-rojo font-display text-2xl font-extrabold text-white shadow-[0_6px_0_#9f1239] active:translate-y-1 active:shadow-[0_2px_0_#9f1239]"
        >
          {copy.game.voteNo}
        </button>
      </div>
    </div>
  );
}

/** Whether the host has to step in for a judge who dropped (never on their own answer). */
export function hostMustJudge(s: PublicRoomState, isHost: boolean, meId: string | null): boolean {
  if (!isHost || s.phase !== 'JUDGING' || !s.vote) return false;
  const judge: PublicPlayer | undefined = s.players.find((p) => p.id === s.judgeId);
  return !judge?.connected && meId !== s.vote.subjectId;
}
