'use client';
import { create } from 'zustand';
import type { ErrorCode, PublicRoomState, ServerPayloads, VoteValue } from '@lasaco/shared';

export type Moment =
  | { type: 'buzz:won'; payload: ServerPayloads['buzz:won'] }
  | { type: 'answer:typed_result'; payload: ServerPayloads['answer:typed_result'] }
  | { type: 'vote:result'; payload: ServerPayloads['vote:result'] }
  | { type: 'round:reveal'; payload: ServerPayloads['round:reveal'] };

export interface GameState {
  code: string | null;
  role: 'player' | 'screen' | null;
  playerId: string | null;
  isHost: boolean;
  snapshot: PublicRoomState | null;
  /** lost: the room is gone (server restart); we keep retrying until the host rebuilds it. */
  status: 'idle' | 'joining' | 'joined' | 'reconnecting' | 'lost' | 'error';
  error: { code: ErrorCode | 'UNKNOWN'; message: string } | null;
  moment: (Moment & { id: number }) | null;
  myVote: VoteValue | null;
  /** Only on the judge's phone (ADR-015): the song of the round they judge. */
  judgeTrack: ServerPayloads['judge:track'] | null;
  connected: boolean;
}

/** The client store changes ONLY from server events (CLAUDE.md conventions). */
export const useGame = create<GameState>(() => ({
  code: null,
  role: null,
  playerId: null,
  isHost: false,
  snapshot: null,
  status: 'idle',
  error: null,
  moment: null,
  myVote: null,
  judgeTrack: null,
  connected: false,
}));

let momentId = 0;
export function pushMoment(m: Moment) {
  useGame.setState({ moment: { ...m, id: ++momentId } });
}

/** Players who compete: a fixed judge only conducts (ADR-015). */
export function contenders(s: PublicRoomState) {
  const { judgeMode, judgeId } = s.settings;
  return s.players.filter((p) => !(judgeMode === 'fixed' && p.id === judgeId));
}

/** Players sorted for tables. */
export function ranking(s: PublicRoomState | null) {
  return [...(s?.players ?? [])].sort((a, b) => b.score - a.score);
}

export function me(s: GameState) {
  return s.snapshot?.players.find((p) => p.id === s.playerId) ?? null;
}
