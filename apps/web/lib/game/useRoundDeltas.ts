'use client';
import { useRef } from 'react';
import type { PublicRoomState } from '@lasaco/shared';

/**
 * Points each player won or lost this round: scores are remembered when a round starts
 * (ROUND_INTRO) and compared with the current ones. Lives in the view that stays mounted.
 */
export function useRoundDeltas(s: PublicRoomState | null): Record<string, number> {
  const base = useRef<{ round: number; scores: Record<string, number> }>({ round: -1, scores: {} });
  if (s && s.phase === 'ROUND_INTRO' && base.current.round !== s.round) {
    base.current = {
      round: s.round,
      scores: Object.fromEntries(s.players.map((p) => [p.id, p.score])),
    };
  }
  if (!s || base.current.round !== s.round) return {};
  const out: Record<string, number> = {};
  for (const p of s.players) {
    const d = p.score - (base.current.scores[p.id] ?? p.score);
    if (d) out[p.id] = d;
  }
  return out;
}
