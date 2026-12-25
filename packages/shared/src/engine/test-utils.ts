import { reduce, createEngine, toPublicState, type EngineConfig } from './index';
import type { EngineAction, EngineState, EngineTrack, Effect, TimerId } from './types';
import type { MatchSettingsInput } from '../types/settings';
import { parseSettings } from '../types/settings';
import type { ServerMessage } from '../protocol/events';

/** Deterministic PRNG (mulberry32). */
export function seededRng(seed = 42): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TRACKS: EngineTrack[] = [
  { id: 't1', title: 'Despacito', artist: 'Luis Fonsi', aliases: [], addedBy: null },
  { id: 't2', title: 'Tusa', artist: 'KAROL G', aliases: [], addedBy: null },
  { id: 't3', title: 'La Bachata', artist: 'Manuel Turizo', aliases: [], addedBy: null },
  { id: 't4', title: 'Persiana Americana', artist: 'Soda Stereo', aliases: [], addedBy: null },
  { id: 't5', title: 'Ojitos Lindos', artist: 'Bad Bunny', aliases: [], addedBy: null },
  { id: 't6', title: 'Gasolina', artist: 'Daddy Yankee', aliases: [], addedBy: null },
];

/**
 * Small driver around the pure reducer: keeps a fake clock, turns `schedule`/`cancel` effects
 * into an in-memory timer list and records every effect.
 */
export class Sim {
  state: EngineState;
  now = 1_000_000;
  timers = new Map<TimerId, { at: number; gen: number }>();
  effects: Effect[] = [];
  rng = seededRng();

  constructor(
    opts: {
      settings?: MatchSettingsInput;
      tracks?: EngineTrack[];
      players?: number;
      config?: Partial<EngineConfig>;
      keepOrder?: boolean;
    } = {},
  ) {
    this.state = createEngine({
      settings: parseSettings({ songCount: 3, ...opts.settings }),
      tracks: opts.tracks ?? TRACKS,
      config: { shuffle: !opts.keepOrder, ...opts.config },
    });
    for (let i = 1; i <= (opts.players ?? 3); i++) this.join(`p${i}`);
  }

  dispatch(action: EngineAction): Effect[] {
    const { state, effects } = reduce(this.state, action, { now: this.now, rng: this.rng });
    this.state = state;
    for (const e of effects) {
      if (e.type === 'schedule') this.timers.set(e.id, { at: this.now + e.inMs, gen: e.gen });
      if (e.type === 'cancel') this.timers.delete(e.id);
    }
    this.effects.push(...effects);
    return effects;
  }

  join(id: string, name = id.toUpperCase()) {
    return this.dispatch({
      type: 'PLAYER_JOIN',
      player: { id, name, avatar: { emoji: '🎵', color: '#7C3AED' } },
    });
  }

  /** Move the clock forward firing due timers in order. */
  advance(ms: number) {
    const target = this.now + ms;
    for (;;) {
      let next: [TimerId, { at: number; gen: number }] | undefined;
      for (const entry of this.timers)
        if (entry[1].at <= target && (!next || entry[1].at < next[1].at)) next = entry;
      if (!next) break;
      this.now = next[1].at;
      this.timers.delete(next[0]);
      this.dispatch({ type: 'TIMER_FIRED', id: next[0], gen: next[1].gen });
    }
    this.now = target;
  }

  /** Every connected player says "seguimos" (REVEAL, ADR-014). */
  allReady() {
    for (const p of this.state.players)
      if (p.connected && !p.left) this.dispatch({ type: 'READY', playerId: p.id });
  }

  /**
   * Fire timers until the phase is `phase` (fails after maxMs). A REVEAL has no timer: unless
   * `phase` is REVEAL itself, everybody says "seguimos" to move on.
   */
  until(phase: EngineState['phase'], maxMs = 120_000) {
    const limit = this.now + maxMs;
    while (this.state.phase !== phase) {
      if (this.state.phase === 'REVEAL') {
        this.allReady();
        if (this.state.phase !== 'REVEAL') continue;
      }
      let next: { at: number } | undefined;
      for (const t of this.timers.values()) if (!next || t.at < next.at) next = t;
      if (!next || next.at > limit)
        throw new Error(`never reached ${phase} (stuck in ${this.state.phase})`);
      this.advance(next.at - this.now);
    }
  }

  /** Start and wait until the snippet of round 1 is audible. */
  startAndListen() {
    this.dispatch({ type: 'START' });
    this.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    this.until('SNIPPET_PLAYING');
    this.advance(this.state.config.playLeadMs + 100);
  }

  buzz(playerId: string, latencyMs = 0) {
    return this.dispatch({ type: 'BUZZ', playerId, latencyMs });
  }

  /** Buzz alone and close the window → ANSWERING. */
  win(playerId: string) {
    this.buzz(playerId);
    this.advance(this.state.config.buzzWindowMs);
  }

  type(playerId: string, text: string) {
    return this.dispatch({ type: 'ANSWER_TYPED', playerId, text });
  }

  vote(playerId: string, value: 'yes' | 'no' | 'unsure') {
    return this.dispatch({ type: 'VOTE', playerId, value });
  }

  get pub() {
    return toPublicState(this.state, this.now);
  }

  get currentTrack() {
    const t = this.state.round?.track;
    if (!t) throw new Error('no round');
    return t;
  }

  score(id: string) {
    return this.state.players.find((p) => p.id === id)?.score;
  }

  emitted<E extends ServerMessage['event']>(event: E) {
    return this.effects
      .filter(
        (e): e is Extract<Effect, { type: 'emit' }> => e.type === 'emit' && e.msg.event === event,
      )
      .map((e) => e.msg.payload as Extract<ServerMessage, { event: E }>['payload']);
  }

  clearEffects() {
    this.effects = [];
  }
}
