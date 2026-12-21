import { classifyAnswer } from '../matching/index';
import type { MatchSettings } from '../types/settings';
import type { LockReason, PublicTrack, RoundMethod, Standing } from '../types/public-state';
import type { ServerMessage } from '../protocol/events';
import type { ErrorCode } from '../protocol/errors';
import type {
  EngineAction,
  EngineConfig,
  EngineContext,
  EngineState,
  EngineTrack,
  Effect,
  PlayerRec,
  ReduceResult,
  RoundRec,
  TimerId,
} from './types';

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  introMs: 2500,
  introMaxMs: 4000,
  playLeadMs: 400,
  buzzWindowMs: 150,
  maxLatencyCompMs: 150,
  speedBonusMs: 1500,
  earlyPressLimit: 3,
  scoreboardMs: 4000,
  revealAudioMs: 5000,
  maxPlayers: 12,
  shuffle: true,
};

const ROUND_PHASES = new Set([
  'ROUND_INTRO',
  'SNIPPET_PLAYING',
  'BUZZ_WAIT',
  'BUZZ_RESOLVING',
  'ANSWERING',
  'VOTING',
]);
const PAUSABLE = new Set([...ROUND_PHASES, 'REVEAL', 'SCOREBOARD']);

export function createEngine(opts: {
  settings: MatchSettings;
  tracks: EngineTrack[];
  config?: Partial<EngineConfig>;
}): EngineState {
  const config: EngineConfig = {
    ...DEFAULT_ENGINE_CONFIG,
    playLeadMs: opts.settings.mode === 'remote' ? 1200 : DEFAULT_ENGINE_CONFIG.playLeadMs,
    ...opts.config,
  };
  return {
    phase: 'LOBBY',
    settings: opts.settings,
    config,
    pool: dedupe(opts.tracks),
    queue: [],
    played: [],
    players: [],
    round: null,
    history: [],
    timers: {},
    timerGen: 0,
    paused: null,
    standings: null,
  };
}

function dedupe(tracks: EngineTrack[]): EngineTrack[] {
  const seen = new Set<string>();
  return tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
}

/** Effective snippet durations (SPEC §3.2 `progressiveSnippets`). */
export function levelDurations(settings: MatchSettings): number[] {
  const levels = settings.snippetLevelsMs;
  return settings.progressiveSnippets ? levels : levels.map(() => levels[0] ?? 1000);
}

function pointsFor(settings: MatchSettings, level: number): number {
  const idx = settings.progressiveSnippets ? level : 0;
  return settings.pointsByLevel[idx] ?? settings.pointsByLevel.at(-1) ?? 0;
}

export function publicTrack(t: EngineTrack): PublicTrack {
  return {
    title: t.title,
    artist: t.artist,
    cover: t.cover ?? null,
    deezerUrl: t.deezerUrl ?? null,
  };
}

function average(xs: number[]): number | null {
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

/** SPEC §3.3: score desc, then lower average reaction on correct answers; full ties share. */
export function computeStandings(players: PlayerRec[]): Standing[] {
  const rows = players
    .filter((p) => !p.left)
    .map((p) => ({ p, avg: average(p.stats.reactions) }))
    .sort(
      (a, b) =>
        b.p.score - a.p.score ||
        (a.avg ?? Number.POSITIVE_INFINITY) - (b.avg ?? Number.POSITIVE_INFINITY),
    );
  const out: Standing[] = [];
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const prevOut = out[i - 1];
    const tied = prev && prevOut && prev.p.score === row.p.score && prev.avg === row.avg;
    out.push({
      playerId: row.p.id,
      name: row.p.name,
      avatar: row.p.avatar,
      score: row.p.score,
      position: tied ? prevOut.position : i + 1,
      avgReactionMs: row.avg,
    });
  });
  return out;
}

// ---------------------------------------------------------------------------

class Tx {
  readonly fx: Effect[] = [];
  constructor(
    public s: EngineState,
    readonly now: number,
    readonly rng: () => number,
  ) {}

  get round(): RoundRec {
    if (!this.s.round) throw new Error('no active round');
    return this.s.round;
  }

  emit(msg: ServerMessage) {
    this.fx.push({ type: 'emit', msg });
  }
  error(code: ErrorCode, playerId?: string) {
    this.fx.push(
      playerId === undefined ? { type: 'error', code } : { type: 'error', code, playerId },
    );
  }
  schedule(id: TimerId, inMs: number) {
    const gen = ++this.s.timerGen;
    this.s.timers[id] = { at: this.now + inMs, gen };
    this.fx.push({ type: 'schedule', id, inMs, gen });
  }
  cancel(...ids: TimerId[]) {
    for (const id of ids) {
      if (!this.s.timers[id]) continue;
      delete this.s.timers[id];
      this.fx.push({ type: 'cancel', id });
    }
  }
  cancelAll() {
    this.cancel(...(Object.keys(this.s.timers) as TimerId[]));
  }

  player(id: string): PlayerRec | undefined {
    return this.s.players.find((p) => p.id === id && !p.left);
  }
  connected(): PlayerRec[] {
    return this.s.players.filter((p) => p.connected && !p.left);
  }
  canBuzz(): PlayerRec[] {
    const locks = this.s.round?.locks ?? {};
    return this.connected().filter((p) => !locks[p.id]);
  }
  scores(): Record<string, number> {
    return Object.fromEntries(this.s.players.filter((p) => !p.left).map((p) => [p.id, p.score]));
  }
  lockedIds(): string[] {
    return Object.keys(this.s.round?.locks ?? {});
  }
}

export function reduce(state: EngineState, action: EngineAction, ctx: EngineContext): ReduceResult {
  const tx = new Tx(structuredClone(state), ctx.now, ctx.rng);
  const before = state.phase;
  handle(tx, action);
  const s = tx.s;
  if (s.phase !== before) {
    const timerId = mainTimer(s);
    tx.fx.push({
      type: 'emit',
      msg: {
        event: 'room:phase',
        payload: {
          phase: s.phase,
          round: s.round ? s.round.index + 1 : 0,
          totalRounds: s.queue.length,
          level: s.round?.level ?? 0,
          deadlineAt: timerId ? (s.timers[timerId]?.at ?? null) : null,
        },
      },
    });
  }
  return { state: s, effects: tx.fx };
}

/** The timer that defines the deadline of the current phase. */
export function mainTimer(s: EngineState, phase = s.phase): TimerId | null {
  switch (phase) {
    case 'SNIPPET_PLAYING':
      return 'snippet_end';
    case 'BUZZ_WAIT':
      return s.timers.extend || s.paused?.remaining.extend !== undefined ? 'extend' : 'give_up';
    case 'BUZZ_RESOLVING':
      return 'buzz_window';
    case 'ANSWERING':
      return 'answer';
    case 'VOTING':
      return 'vote';
    case 'REVEAL':
      return 'reveal';
    case 'SCOREBOARD':
      return 'scoreboard';
    default:
      return null;
  }
}

function handle(tx: Tx, a: EngineAction): void {
  const s = tx.s;
  switch (a.type) {
    case 'PLAYER_JOIN': {
      const existing = s.players.find((p) => p.id === a.player.id);
      if (existing && !existing.left) {
        existing.name = a.player.name;
        existing.avatar = a.player.avatar;
        existing.connected = true;
        return;
      }
      if (s.phase !== 'LOBBY') return tx.error('GAME_IN_PROGRESS', a.player.id);
      if (s.players.length >= s.config.maxPlayers) return tx.error('ROOM_FULL', a.player.id);
      s.players.push({
        ...a.player,
        score: 0,
        connected: true,
        left: false,
        stats: { correctTyped: 0, correctHum: 0, wrong: 0, reactions: [] },
      });
      return;
    }
    case 'PLAYER_REMOVE': {
      if (s.phase === 'LOBBY') {
        s.players = s.players.filter((p) => p.id !== a.playerId);
        return;
      }
      const p = tx.player(a.playerId);
      if (!p) return;
      p.left = true;
      onDisconnect(tx, p);
      return;
    }
    case 'PLAYER_CONNECTION': {
      const p = tx.player(a.playerId);
      if (!p || p.connected === a.connected) return;
      if (a.connected) {
        p.connected = true;
        return;
      }
      onDisconnect(tx, p);
      return;
    }
    case 'ADD_TRACKS':
      if (s.phase !== 'LOBBY') return tx.error('WRONG_PHASE');
      s.pool = dedupe([...s.pool, ...a.tracks]);
      return;
    case 'UPDATE_SETTINGS':
      if (s.phase !== 'LOBBY') return tx.error('WRONG_PHASE');
      s.settings = a.settings;
      return;
    case 'START':
      return start(tx, a.skipPlayed ?? false);
    case 'REMATCH':
      return rematch(tx);
    case 'AUDIO_LOADED': {
      const r = s.round;
      if (!r || r.index + 1 !== a.round) return;
      r.audioReady = true;
      if (s.phase === 'ROUND_INTRO' && r.introElapsed) startSnippet(tx, r.level);
      return;
    }
    case 'BUZZ':
      return buzz(tx, a.playerId, a.latencyMs);
    case 'ANSWER_TYPED':
      return answerTyped(tx, a.playerId, a.text);
    case 'ANSWER_HUM': {
      if (s.phase !== 'ANSWERING') return tx.error('WRONG_PHASE', a.playerId);
      if (tx.round.winnerId !== a.playerId) return tx.error('NOT_YOUR_TURN', a.playerId);
      if (!s.settings.allowHumming) return tx.error('HUMMING_DISABLED', a.playerId);
      return openVote(tx, 'hum', a.playerId);
    }
    case 'VOTE':
      return castVote(tx, a.playerId, a.value);
    case 'PAUSE':
      return pause(tx);
    case 'RESUME':
      return resume(tx);
    case 'SKIP':
      if (!ROUND_PHASES.has(s.phase)) return tx.error('WRONG_PHASE');
      return reveal(tx, null, 'none', 0);
    case 'NEXT':
      if (s.phase === 'REVEAL') return toScoreboard(tx);
      if (s.phase === 'SCOREBOARD') return advance(tx);
      return tx.error('WRONG_PHASE');
    case 'TIMER_FIRED': {
      const t = s.timers[a.id];
      if (!t || t.gen !== a.gen) return;
      delete s.timers[a.id];
      return onTimer(tx, a.id);
    }
  }
}

function onTimer(tx: Tx, id: TimerId): void {
  const s = tx.s;
  const r = s.round;
  switch (id) {
    case 'intro':
      if (!r) return;
      r.introElapsed = true;
      if (r.audioReady) return startSnippet(tx, r.level);
      tx.schedule('intro_max', Math.max(0, s.config.introMaxMs - s.config.introMs));
      return;
    case 'intro_max':
      if (r) startSnippet(tx, r.level);
      return;
    case 'snippet_end': {
      s.phase = 'BUZZ_WAIT';
      const last = !r || r.level >= levelDurations(s.settings).length - 1;
      if (last) tx.schedule('give_up', s.settings.giveUpAfterMs);
      else tx.schedule('extend', s.settings.extendAfterMs);
      return;
    }
    case 'extend':
      if (r) startSnippet(tx, r.level + 1);
      return;
    case 'give_up':
      return reveal(tx, null, 'none', 0);
    case 'buzz_window':
      return resolveBuzz(tx);
    case 'answer':
      if (r?.winnerId) wrong(tx, r.winnerId);
      return;
    case 'vote': {
      const v = r?.vote;
      if (!v) return;
      const { yes, no } = tally(v.votes);
      return resolveVote(tx, yes > no);
    }
    case 'reveal':
      return toScoreboard(tx);
    case 'scoreboard':
      return advance(tx);
  }
}

// --- lifecycle -------------------------------------------------------------

function start(tx: Tx, skipPlayed: boolean): void {
  const s = tx.s;
  if (s.phase !== 'LOBBY') return tx.error('WRONG_PHASE');
  // ADR-011: no minimum beyond one connected player (solo games are allowed).
  if (tx.connected().length < 1) return tx.error('NOT_ENOUGH_PLAYERS');
  if (!s.pool.length) return tx.error('NO_TRACKS');
  const played = new Set(s.played);
  const pool = skipPlayed ? s.pool.filter((t) => !played.has(t.id)) : [...s.pool];
  if (!pool.length) return tx.error('NO_FRESH_TRACKS');
  if (s.config.shuffle) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(tx.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j] as EngineTrack, pool[i] as EngineTrack];
    }
  }
  // "aleatorio sin repetición, priorizando las menos jugadas" (stable sort keeps the shuffle)
  pool.sort((a, b) => (a.timesPlayed ?? 0) - (b.timesPlayed ?? 0));
  s.queue = pool.slice(0, Math.min(s.settings.songCount, pool.length));
  s.history = [];
  beginRound(tx, 0);
}

/** ADR-011: same room, same players and pool; scores, rounds and kicked-out players reset. */
function rematch(tx: Tx): void {
  const s = tx.s;
  if (s.phase !== 'GAME_OVER') return tx.error('WRONG_PHASE');
  const played = new Set(s.played);
  for (const r of s.history) played.add(r.trackId);
  s.played = [...played];
  s.players = s.players
    .filter((p) => !p.left)
    .map((p) => ({
      ...p,
      score: 0,
      stats: { correctTyped: 0, correctHum: 0, wrong: 0, reactions: [] },
    }));
  s.queue = [];
  s.history = [];
  s.round = null;
  s.standings = null;
  s.paused = null;
  s.phase = 'LOBBY';
}

function beginRound(tx: Tx, index: number): void {
  const s = tx.s;
  const track = s.queue[index];
  if (!track) return gameOver(tx);
  const locks: Record<string, LockReason> = {};
  if (s.settings.ownSongsLocked && track.addedBy) {
    const uploader = tx.player(track.addedBy);
    const others = tx.connected().filter((p) => p.id !== track.addedBy);
    if (uploader && others.length > 0) locks[uploader.id] = 'own';
  }
  s.round = {
    index,
    track,
    level: 0,
    locks,
    earlyPresses: {},
    audioReady: false,
    introElapsed: false,
    snippetStartAt: null,
    buzzes: [],
    winnerId: null,
    reactionMs: null,
    vote: null,
    lastTyped: null,
    result: null,
  };
  s.phase = 'ROUND_INTRO';
  tx.fx.push({ type: 'prepare_audio', round: index + 1, trackId: track.id });
  tx.schedule('intro', s.config.introMs);
}

function startSnippet(tx: Tx, level: number): void {
  const s = tx.s;
  const r = tx.round;
  tx.cancel(
    'intro',
    'intro_max',
    'snippet_end',
    'extend',
    'give_up',
    'buzz_window',
    'answer',
    'vote',
  );
  if (tx.canBuzz().length === 0) return reveal(tx, null, 'none', 0);
  const durations = levelDurations(s.settings);
  const lvl = Math.min(level, durations.length - 1);
  const durationMs = durations[lvl] ?? 1000;
  const startAt = tx.now + s.config.playLeadMs;
  r.level = lvl;
  r.snippetStartAt = startAt;
  r.buzzes = [];
  r.winnerId = null;
  r.reactionMs = null;
  r.vote = null;
  s.phase = 'SNIPPET_PLAYING';
  tx.fx.push({ type: 'play', round: r.index + 1, level: lvl, startAt, durationMs, offsetMs: 0 });
  tx.emit({ event: 'buzz:open', payload: { lockedPlayerIds: tx.lockedIds() } });
  tx.schedule('snippet_end', s.config.playLeadMs + durationMs);
}

function reveal(tx: Tx, winnerId: string | null, method: RoundMethod, points: number): void {
  const s = tx.s;
  const r = tx.round;
  tx.cancelAll();
  tx.fx.push({ type: 'stop', at: tx.now });
  const result = {
    round: r.index + 1,
    trackId: r.track.id,
    winnerId,
    method,
    level: r.level,
    reactionMs: winnerId ? r.reactionMs : null,
    points,
  };
  r.result = result;
  s.history.push(result);
  s.phase = 'REVEAL';
  tx.emit({
    event: 'round:reveal',
    payload: {
      round: r.index + 1,
      track: publicTrack(r.track),
      addedBy: r.track.addedBy ?? null,
      winnerId,
      method,
      pointsAwarded: points,
      scores: tx.scores(),
    },
  });
  tx.fx.push({
    type: 'play',
    round: r.index + 1,
    level: null,
    startAt: tx.now + s.config.playLeadMs,
    durationMs: Math.min(s.config.revealAudioMs, s.settings.revealMs - 500),
    offsetMs: 0,
  });
  tx.schedule('reveal', s.settings.revealMs);
}

function toScoreboard(tx: Tx): void {
  tx.cancelAll();
  tx.fx.push({ type: 'stop', at: tx.now });
  tx.s.phase = 'SCOREBOARD';
  tx.schedule('scoreboard', tx.s.config.scoreboardMs);
}

function advance(tx: Tx): void {
  tx.cancelAll();
  const next = (tx.s.round?.index ?? -1) + 1;
  if (next < tx.s.queue.length) beginRound(tx, next);
  else gameOver(tx);
}

function gameOver(tx: Tx): void {
  const s = tx.s;
  tx.cancelAll();
  s.phase = 'GAME_OVER';
  const standings = computeStandings(s.players);
  s.standings = standings;
  tx.emit({ event: 'game:over', payload: { podium: standings.slice(0, 3), scores: standings } });
  tx.fx.push({
    type: 'game_over',
    standings,
    rounds: s.history,
    players: s.players,
    tracks: s.queue,
  });
}

// --- buzzer ----------------------------------------------------------------

function buzz(tx: Tx, playerId: string, latencyMs: number): void {
  const s = tx.s;
  const r = s.round;
  const p = tx.player(playerId);
  if (!r || !p || !p.connected || r.locks[playerId]) return;
  const compensated = tx.now - Math.min(Math.max(0, latencyMs), s.config.maxLatencyCompMs);

  const early =
    s.phase === 'ROUND_INTRO' ||
    (s.phase === 'SNIPPET_PLAYING' && r.snippetStartAt !== null && compensated < r.snippetStartAt);
  if (early) {
    const n = (r.earlyPresses[playerId] ?? 0) + 1;
    r.earlyPresses[playerId] = n;
    if (n >= s.config.earlyPressLimit) r.locks[playerId] = 'spam';
    return;
  }
  if (s.phase === 'SNIPPET_PLAYING' || s.phase === 'BUZZ_WAIT') {
    tx.cancel('snippet_end', 'extend', 'give_up');
    tx.fx.push({ type: 'stop', at: tx.now });
    r.buzzes = [{ playerId, arrival: tx.now, compensated }];
    s.phase = 'BUZZ_RESOLVING';
    tx.schedule('buzz_window', s.config.buzzWindowMs);
    return;
  }
  if (s.phase === 'BUZZ_RESOLVING' && !r.buzzes.some((b) => b.playerId === playerId)) {
    r.buzzes.push({ playerId, arrival: tx.now, compensated });
  }
}

function resolveBuzz(tx: Tx): void {
  const s = tx.s;
  const r = tx.round;
  const winner = [...r.buzzes].sort(
    (a, b) => a.compensated - b.compensated || a.arrival - b.arrival,
  )[0];
  if (!winner) return startSnippet(tx, r.level);
  r.winnerId = winner.playerId;
  r.reactionMs = Math.max(0, winner.compensated - (r.snippetStartAt ?? winner.compensated));
  if (!tx.player(winner.playerId)?.connected) return wrong(tx, winner.playerId);
  s.phase = 'ANSWERING';
  tx.emit({ event: 'buzz:won', payload: { playerId: winner.playerId, reactionMs: r.reactionMs } });
  tx.schedule('answer', s.settings.answerTimeMs);
}

// --- answers & votes ---------------------------------------------------------

function answerTyped(tx: Tx, playerId: string, rawText: string): void {
  const s = tx.s;
  if (s.phase !== 'ANSWERING') return tx.error('WRONG_PHASE', playerId);
  const r = tx.round;
  if (r.winnerId !== playerId) return tx.error('NOT_YOUR_TURN', playerId);
  if (!s.settings.allowTyping) return tx.error('TYPING_DISABLED', playerId);
  const text = rawText.trim().slice(0, 80);
  const { verdict } = classifyAnswer(text, r.track);
  r.lastTyped = { playerId, verdict, text };
  tx.emit({ event: 'answer:typed_result', payload: { playerId, verdict, text } });
  if (verdict === 'correct') return award(tx, playerId, 'typed');
  if (verdict === 'wrong') return wrong(tx, playerId);
  openVote(tx, 'doubtful', playerId, text);
}

function openVote(tx: Tx, kind: 'hum' | 'doubtful', subjectId: string, typedText?: string): void {
  const s = tx.s;
  const r = tx.round;
  tx.cancel('answer');
  const eligible = tx
    .connected()
    .filter((p) => p.id !== subjectId)
    .map((p) => p.id);
  r.vote = {
    kind,
    subjectId,
    eligible,
    votes: {},
    ...(typedText !== undefined ? { typedText } : {}),
  };
  s.phase = 'VOTING';
  tx.schedule('vote', s.settings.voteTimeMs);
  tx.emit({
    event: 'vote:open',
    payload: {
      kind,
      subjectId,
      eligibleIds: eligible,
      deadlineAt: s.timers.vote?.at ?? null,
      ...(kind === 'doubtful' ? { typedText, answer: publicTrack(r.track) } : {}),
    },
  });
  checkVote(tx);
}

function tally(votes: Record<string, 'yes' | 'no'>) {
  const values = Object.values(votes);
  return {
    yes: values.filter((v) => v === 'yes').length,
    no: values.filter((v) => v === 'no').length,
  };
}

function castVote(tx: Tx, playerId: string, value: 'yes' | 'no'): void {
  const s = tx.s;
  if (s.phase !== 'VOTING') return tx.error('WRONG_PHASE', playerId);
  const v = tx.round.vote;
  if (!v || !v.eligible.includes(playerId)) return tx.error('NOT_ELIGIBLE', playerId);
  v.votes[playerId] = value;
  const { yes, no } = tally(v.votes);
  tx.emit({ event: 'vote:update', payload: { yes, no, eligible: v.eligible.length } });
  checkVote(tx);
}

/** CU-19: closes when 👍 > half, or 👎 ≥ half; nobody left to vote → approved. */
function checkVote(tx: Tx): void {
  const v = tx.s.round?.vote;
  if (!v || tx.s.phase !== 'VOTING') return;
  const n = v.eligible.length;
  if (n === 0) return resolveVote(tx, true);
  const { yes, no } = tally(v.votes);
  if (yes > n / 2) return resolveVote(tx, true);
  if (no >= n / 2) return resolveVote(tx, false);
}

function resolveVote(tx: Tx, approved: boolean): void {
  const r = tx.round;
  const v = r.vote;
  if (!v) return;
  tx.cancel('vote');
  const { yes, no } = tally(v.votes);
  tx.emit({ event: 'vote:result', payload: { approved, yes, no } });
  if (approved) return award(tx, v.subjectId, v.kind === 'hum' ? 'hum' : 'typed_vote');
  if (v.kind === 'hum') return wrong(tx, v.subjectId);
  // Rejected doubtful answer: the answer was shown, the song is burned (SPEC §7).
  penalize(tx, v.subjectId);
  reveal(tx, null, 'none', 0);
}

function award(tx: Tx, playerId: string, method: RoundMethod): void {
  const s = tx.s;
  const r = tx.round;
  const p = tx.player(playerId);
  const reaction = r.reactionMs ?? Number.POSITIVE_INFINITY;
  const points =
    pointsFor(s.settings, r.level) +
    (s.settings.speedBonus && reaction < s.config.speedBonusMs ? 1 : 0);
  if (p) {
    p.score += points;
    if (method === 'hum') p.stats.correctHum++;
    else p.stats.correctTyped++;
    if (r.reactionMs !== null) p.stats.reactions.push(r.reactionMs);
  }
  reveal(tx, playerId, method, points);
}

function penalize(tx: Tx, playerId: string): void {
  const p = tx.player(playerId);
  if (!p) return;
  p.score = Math.max(0, p.score - tx.s.settings.wrongPenalty);
  p.stats.wrong++;
}

/** Wrong answer / timeout / rejected hum: lock, penalize and resume the same level. */
function wrong(tx: Tx, playerId: string): void {
  const r = tx.round;
  r.locks[playerId] = 'wrong';
  penalize(tx, playerId);
  startSnippet(tx, r.level);
}

// --- connection & pause -------------------------------------------------------

function onDisconnect(tx: Tx, p: PlayerRec): void {
  const s = tx.s;
  p.connected = false;
  const r = s.round;
  if (!r) return;
  switch (s.phase) {
    case 'ANSWERING':
      if (r.winnerId === p.id) wrong(tx, p.id);
      return;
    case 'VOTING':
      if (r.vote) {
        r.vote.eligible = r.vote.eligible.filter((id) => id !== p.id);
        delete r.vote.votes[p.id];
        checkVote(tx);
      }
      return;
    case 'SNIPPET_PLAYING':
    case 'BUZZ_WAIT':
      if (tx.canBuzz().length === 0) reveal(tx, null, 'none', 0);
      return;
    default:
      return;
  }
}

function pause(tx: Tx): void {
  const s = tx.s;
  if (!PAUSABLE.has(s.phase)) return tx.error('WRONG_PHASE');
  const remaining: Partial<Record<TimerId, number>> = {};
  for (const [id, t] of Object.entries(s.timers) as [TimerId, { at: number }][]) {
    remaining[id] = Math.max(0, t.at - tx.now);
  }
  tx.cancelAll();
  tx.fx.push({ type: 'stop', at: tx.now });
  s.paused = { from: s.phase, remaining };
  s.phase = 'PAUSED';
}

function resume(tx: Tx): void {
  const s = tx.s;
  if (s.phase !== 'PAUSED' || !s.paused) return tx.error('WRONG_PHASE');
  const { from, remaining } = s.paused;
  s.paused = null;
  s.phase = from;
  if (from === 'SNIPPET_PLAYING' && s.round) return startSnippet(tx, s.round.level);
  for (const [id, ms] of Object.entries(remaining) as [TimerId, number][]) tx.schedule(id, ms);
  // Things may have changed while paused.
  const r = s.round;
  if (!r) return;
  if (from === 'ANSWERING' && r.winnerId && !tx.player(r.winnerId)?.connected)
    return wrong(tx, r.winnerId);
  if (from === 'VOTING' && r.vote) {
    r.vote.eligible = r.vote.eligible.filter((id) => tx.player(id)?.connected);
    return checkVote(tx);
  }
  if (from === 'BUZZ_WAIT' && tx.canBuzz().length === 0) return reveal(tx, null, 'none', 0);
}
