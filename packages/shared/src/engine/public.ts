import type { EnginePublicState, PublicVote } from '../types/public-state';
import type { EngineState } from './types';
import { levelDurations, mainTimer, publicTrack, tally } from './engine';

/** Public projection of the engine state (SPEC §7.1). Never includes the current track. */
export function toPublicState(s: EngineState, _now: number): EnginePublicState {
  const r = s.round;
  const showLocks = r && s.phase !== 'GAME_OVER';
  const playedIds = new Set(s.played);
  const timerId = mainTimer(s, s.paused?.from ?? s.phase);
  let vote: PublicVote | null = null;
  const votePhase = s.paused?.from ?? s.phase;
  if (r?.vote && (votePhase === 'VOTING' || votePhase === 'JUDGING')) {
    // With a judge, only the judge gets to see the answer (ADR-015, sent privately).
    const showAnswer = r.vote.kind === 'doubtful' && !r.judgeId;
    vote = {
      kind: r.vote.kind,
      subjectId: r.vote.subjectId,
      eligibleIds: r.vote.eligible,
      ...tally(r.vote.votes),
      deadlineAt: s.timers.vote?.at ?? null,
      ...(r.vote.kind === 'doubtful' ? { typedText: r.vote.typedText ?? '' } : {}),
      ...(showAnswer ? { answer: publicTrack(r.track) } : {}),
      ...(r.vote.kind === 'hum_confirm' ? { answer: publicTrack(r.track) } : {}),
    };
  }
  const revealed =
    r?.result &&
    (s.phase === 'REVEAL' ||
      s.phase === 'SCOREBOARD' ||
      s.paused?.from === 'REVEAL' ||
      s.paused?.from === 'SCOREBOARD');
  const inSnippet =
    s.phase === 'SNIPPET_PLAYING' || s.phase === 'BUZZ_WAIT' || s.phase === 'BUZZ_RESOLVING';
  return {
    phase: s.phase,
    pausedFrom: s.paused?.from ?? null,
    round: r ? r.index + 1 : 0,
    totalRounds: s.queue.length,
    level: r?.level ?? 0,
    levelCount: levelDurations(s.settings).length,
    players: s.players
      .filter((p) => !p.left)
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        score: p.score,
        connected: p.connected,
        lockedReason: (showLocks && r.locks[p.id]) || null,
      })),
    buzzWinnerId: r?.winnerId ?? null,
    deadlineAt: timerId && s.phase !== 'PAUSED' ? (s.timers[timerId]?.at ?? null) : null,
    pausedRemainingMs: s.paused && timerId ? (s.paused.remaining[timerId] ?? null) : null,
    snippet:
      r && inSnippet && r.snippetStartAt !== null
        ? {
            level: r.level,
            startAt: r.snippetStartAt,
            durationMs: levelDurations(s.settings)[r.level] ?? 0,
          }
        : null,
    vote,
    lastTyped: r?.lastTyped ?? null,
    reveal:
      revealed && r.result
        ? {
            round: r.index + 1,
            track: publicTrack(r.track),
            addedBy: r.track.addedBy ?? null,
            winnerId: r.result.winnerId,
            method: r.result.method,
            pointsAwarded: r.result.points,
          }
        : null,
    readyIds: r && (s.phase === 'REVEAL' || s.paused?.from === 'REVEAL') ? [...r.ready] : [],
    judgeId: r && s.phase !== 'GAME_OVER' ? r.judgeId : null,
    standings: s.phase === 'GAME_OVER' ? s.standings : null,
    trackCount: s.pool.length,
    playedTrackCount: s.pool.filter((t) => playedIds.has(t.id)).length,
    settings: s.settings,
  };
}
