import type { MatchSettings } from '../types/settings';
import type {
  Avatar,
  JudgeMode,
  LockReason,
  Phase,
  RoundMethod,
  Standing,
  Verdict,
  VoteKind,
  VoteValue,
} from '../types/public-state';
import type { ServerMessage } from '../protocol/events';
import type { ErrorCode } from '../protocol/errors';

/** Timer ids are fixed per phase (game-engine skill). */
export type TimerId =
  | 'intro'
  | 'intro_max'
  | 'snippet_end'
  | 'extend'
  | 'give_up'
  | 'buzz_window'
  | 'answer'
  | 'vote'
  | 'scoreboard';

export interface EngineTrack {
  id: string;
  title: string;
  artist: string;
  aliases?: string[];
  /** Player id of whoever added the song (ownSongsLocked). */
  addedBy?: string | null;
  cover?: string | null;
  deezerUrl?: string | null;
  timesPlayed?: number;
}

export interface EngineConfig {
  introMs: number;
  /** Max total intro time while waiting for audio to load (SPEC §11.1 `audio:loaded`). */
  introMaxMs: number;
  /** Margin between the play order and the audible start (400 ms screen / 1200 ms remote). */
  playLeadMs: number;
  buzzWindowMs: number;
  maxLatencyCompMs: number;
  speedBonusMs: number;
  earlyPressLimit: number;
  scoreboardMs: number;
  revealAudioMs: number;
  maxPlayers: number;
  /** Shuffle the pool at start (tests turn it off for deterministic order). */
  shuffle: boolean;
}

export interface PlayerStats {
  correctTyped: number;
  correctHum: number;
  wrong: number;
  /** Reaction times (ms) of correct answers. */
  reactions: number[];
}

export interface PlayerRec {
  id: string;
  name: string;
  avatar: Avatar;
  score: number;
  connected: boolean;
  /** Left or kicked during the game: hidden from tables. */
  left: boolean;
  stats: PlayerStats;
}

export interface BuzzRec {
  playerId: string;
  arrival: number;
  compensated: number;
}

export interface VoteRec {
  kind: VoteKind;
  subjectId: string;
  eligible: string[];
  votes: Record<string, VoteValue>;
  typedText?: string;
}

export interface RoundResult {
  round: number;
  trackId: string;
  winnerId: string | null;
  method: RoundMethod;
  level: number;
  reactionMs: number | null;
  points: number;
}

export interface RoundRec {
  /** 0-based index in the queue. */
  index: number;
  track: EngineTrack;
  level: number;
  locks: Record<string, LockReason>;
  earlyPresses: Record<string, number>;
  audioReady: boolean;
  introElapsed: boolean;
  snippetStartAt: number | null;
  buzzes: BuzzRec[];
  winnerId: string | null;
  reactionMs: number | null;
  vote: VoteRec | null;
  lastTyped: { playerId: string; verdict: Verdict; text: string } | null;
  result: RoundResult | null;
  /** Players who pressed "seguimos" during REVEAL (ADR-014). */
  ready: string[];
  /** Who settles hums and doubtful answers this round (ADR-015). */
  judgeId: string | null;
}

export interface EngineState {
  phase: Phase;
  settings: MatchSettings;
  config: EngineConfig;
  pool: EngineTrack[];
  queue: EngineTrack[];
  /** Ids of tracks heard in earlier matches of this room (rematch, ADR-011). */
  played: string[];
  /** Songs shown and taken out of this match by a failed hum confirmation (ADR-014). */
  burned: EngineTrack[];
  /** Next turn of the rotating judge (ADR-015). */
  judgeTurn: number;
  players: PlayerRec[];
  round: RoundRec | null;
  history: RoundResult[];
  timers: Partial<Record<TimerId, { at: number; gen: number }>>;
  timerGen: number;
  paused: { from: Phase; remaining: Partial<Record<TimerId, number>> } | null;
  standings: Standing[] | null;
}

export type EngineAction =
  | { type: 'PLAYER_JOIN'; player: { id: string; name: string; avatar: Avatar } }
  | { type: 'PLAYER_REMOVE'; playerId: string }
  | { type: 'PLAYER_CONNECTION'; playerId: string; connected: boolean }
  | { type: 'ADD_TRACKS'; tracks: EngineTrack[] }
  | { type: 'UPDATE_SETTINGS'; settings: MatchSettings }
  /** skipPlayed: leave out tracks already heard in this room (rematch, ADR-011). */
  | { type: 'START'; skipPlayed?: boolean }
  /** Back to the lobby with the same players and pool, scores reset (ADR-011). */
  | { type: 'REMATCH' }
  | { type: 'AUDIO_LOADED'; round: number }
  | { type: 'BUZZ'; playerId: string; latencyMs: number }
  | { type: 'ANSWER_TYPED'; playerId: string; text: string }
  | { type: 'ANSWER_HUM'; playerId: string }
  | { type: 'VOTE'; playerId: string; value: VoteValue }
  /** Lobby: how hums are judged and, for a fixed judge, who (ADR-015). */
  | { type: 'SET_JUDGE'; mode: JudgeMode; judgeId: string | null }
  /**
   * The judge's call in JUDGING. asHost: the host decides because the judge dropped
   * (never on their own answer).
   */
  | { type: 'JUDGE_VERDICT'; playerId: string | null; asHost: boolean; value: 'yes' | 'no' }
  /** "Seguimos": the player is ready for the next round (REVEAL, ADR-014). */
  | { type: 'READY'; playerId: string }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'SKIP' }
  | { type: 'NEXT' }
  | { type: 'TIMER_FIRED'; id: TimerId; gen: number };

export type Effect =
  | { type: 'schedule'; id: TimerId; inMs: number; gen: number }
  | { type: 'cancel'; id: TimerId }
  | { type: 'emit'; msg: ServerMessage }
  /** The server creates audio tokens for the devices that play and sends `round:intro`. */
  | { type: 'prepare_audio'; round: number; trackId: string }
  /** Tell the judge (only them) which song is playing, with audio to listen to (ADR-015). */
  | { type: 'judge_track'; round: number; playerId: string; trackId: string }
  /** level = null → reveal playback. */
  | {
      type: 'play';
      round: number;
      level: number | null;
      startAt: number;
      durationMs: number;
      offsetMs: number;
    }
  | { type: 'stop'; at: number }
  | { type: 'error'; code: ErrorCode; playerId?: string }
  | {
      type: 'game_over';
      standings: Standing[];
      rounds: RoundResult[];
      players: PlayerRec[];
      tracks: EngineTrack[];
    };

export interface EngineContext {
  now: number;
  rng: () => number;
}

export interface ReduceResult {
  state: EngineState;
  effects: Effect[];
}
