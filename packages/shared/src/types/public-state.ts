import type { MatchSettings } from './settings';

export const PHASES = [
  'LOBBY',
  'ROUND_INTRO',
  'SNIPPET_PLAYING',
  'BUZZ_WAIT',
  'BUZZ_RESOLVING',
  'ANSWERING',
  'VOTING',
  'REVEAL',
  'SCOREBOARD',
  'GAME_OVER',
  'PAUSED',
] as const;
export type Phase = (typeof PHASES)[number];

/** hum_fake: hummed a song the group later said was not this one (ADR-014). */
export type LockReason = 'wrong' | 'own' | 'spam' | 'hum_fake';
export type RoundMethod = 'typed' | 'typed_vote' | 'hum' | 'none';
/** hum_confirm: after an approved hum the song is shown and the group confirms it (ADR-014). */
export type VoteKind = 'hum' | 'doubtful' | 'hum_confirm';
export type Verdict = 'correct' | 'wrong' | 'doubtful';

export interface Avatar {
  emoji: string;
  color: string;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: Avatar;
  score: number;
  connected: boolean;
  /** Why the player cannot buzz in the current round (null = free). */
  lockedReason: LockReason | null;
}

export interface PublicTrack {
  title: string;
  artist: string;
  cover: string | null;
  deezerUrl: string | null;
}

export interface PublicVote {
  kind: VoteKind;
  subjectId: string;
  eligibleIds: string[];
  yes: number;
  no: number;
  deadlineAt: number | null;
  /** Doubtful answers and hum confirmations: the answer is shown so the group can judge. */
  typedText?: string;
  answer?: PublicTrack;
}

export interface PublicReveal {
  round: number;
  track: PublicTrack;
  addedBy: string | null;
  winnerId: string | null;
  method: RoundMethod;
  pointsAwarded: number;
}

export interface Standing {
  playerId: string;
  name: string;
  avatar: Avatar;
  score: number;
  position: number;
  avgReactionMs: number | null;
}

/** What the engine exposes. Never contains the current track before the reveal. */
export interface EnginePublicState {
  phase: Phase;
  /** Phase we will return to when the game is resumed (only while PAUSED). */
  pausedFrom: Phase | null;
  /** 1-based round number (0 in LOBBY). */
  round: number;
  totalRounds: number;
  /** 0-based snippet level. */
  level: number;
  levelCount: number;
  players: PublicPlayer[];
  buzzWinnerId: string | null;
  /** Server time when the current phase times out (null when it does not, or while paused). */
  deadlineAt: number | null;
  /** Remaining ms of the current phase while paused. */
  pausedRemainingMs: number | null;
  snippet: { level: number; startAt: number; durationMs: number } | null;
  vote: PublicVote | null;
  lastTyped: { playerId: string; verdict: Verdict; text: string } | null;
  reveal: PublicReveal | null;
  /** Players who already asked for the next round during REVEAL (ADR-014). */
  readyIds: string[];
  standings: Standing[] | null;
  trackCount: number;
  /** Tracks of the pool already heard in earlier matches of this room (ADR-011). */
  playedTrackCount: number;
  settings: MatchSettings;
}

export interface PublicRoomState extends EnginePublicState {
  code: string;
  hostPlayerId: string | null;
  screens: { connected: number; audioReady: number };
  serverNow: number;
}
