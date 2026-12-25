import {
  createEngine,
  errorPayload,
  publicTrack,
  reduce,
  toPublicState,
  type EngineAction,
  type EngineConfig,
  type EngineState,
  type EngineTrack,
  type ErrorCode,
  type MatchSettings,
  type PublicRoomState,
  type TimerId,
  type Effect,
} from '@lasaco/shared';
import type { AudioTokenStore } from '../music/audio';
import { LatencyTracker } from '../time/latency';
import type { GameNamespace, GameSocket, Logger } from './types';
import { randomId, randomToken } from './names';

export interface Member {
  socket: GameSocket;
  role: 'player' | 'screen';
  playerId: string | null;
  isHost: boolean;
  audioUnlocked: boolean;
  audioLoadedRound: number;
  lastBuzzSeq: number;
  latency: LatencyTracker;
}

/**
 * One live game: wraps the pure engine, turns its effects into timers / socket emits and keeps
 * the bookkeeping the engine does not care about (sockets, tokens, host, audio devices).
 */
export class Room {
  state: EngineState;
  readonly members = new Map<string, Member>();
  private readonly playerTokens = new Map<string, string>(); // token → playerId
  readonly kicked = new Set<string>();
  private readonly timers = new Map<TimerId, NodeJS.Timeout>();
  private snapshotQueued = false;
  emptySince: number | null = Date.now();
  hostPlayerId: string | null = null;
  private destroyed = false;
  /** Tracks added from the lobby, per player (limit). */
  readonly addedByPlayer = new Map<string, number>();

  constructor(
    readonly code: string,
    readonly hostToken: string,
    settings: MatchSettings,
    tracks: EngineTrack[],
    private readonly ns: GameNamespace,
    private readonly tokens: AudioTokenStore,
    private readonly log: Logger,
    engineConfig: Partial<EngineConfig> = {},
  ) {
    this.state = createEngine({ settings, tracks, config: engineConfig });
  }

  get audioRoom() {
    return `${this.code}:audio`;
  }

  // --- dispatch -------------------------------------------------------------

  dispatch(action: EngineAction, origin?: GameSocket): Effect[] {
    if (this.destroyed) return [];
    const { state, effects } = reduce(this.state, action, { now: Date.now(), rng: Math.random });
    this.state = state;
    this.run(effects, origin);
    this.queueSnapshot();
    return effects;
  }

  private run(effects: Effect[], origin?: GameSocket) {
    for (const e of effects) {
      switch (e.type) {
        case 'schedule': {
          clearTimeout(this.timers.get(e.id));
          this.timers.set(
            e.id,
            setTimeout(() => {
              this.timers.delete(e.id);
              this.dispatch({ type: 'TIMER_FIRED', id: e.id, gen: e.gen });
            }, e.inMs),
          );
          break;
        }
        case 'cancel':
          clearTimeout(this.timers.get(e.id));
          this.timers.delete(e.id);
          break;
        case 'emit':
          this.ns.to(this.code).emit(e.msg.event, e.msg.payload as never);
          break;
        case 'prepare_audio':
          this.prepareAudio(e.round, e.trackId);
          break;
        case 'judge_track':
          this.sendJudgeTrack(e.playerId);
          break;
        case 'play':
          this.ns.to(this.audioRoom).emit('snippet:play', {
            round: e.round,
            level: e.level,
            durationMs: e.durationMs,
            startAt: e.startAt,
            offsetMs: e.offsetMs,
          });
          break;
        case 'stop':
          this.ns.to(this.audioRoom).emit('snippet:stop', { at: e.at });
          break;
        case 'error': {
          const targets = e.playerId ? this.socketsOf(e.playerId) : origin ? [origin] : [];
          for (const s of targets) s.emit('error', errorPayload(e.code));
          break;
        }
        case 'game_over':
          // M6: persist with save_match. For now, a structured log without personal data.
          this.log.info(
            {
              roomCode: this.code,
              event: 'game_over',
              rounds: e.rounds.length,
              players: e.standings.length,
            },
            'game over',
          );
          break;
      }
    }
  }

  /** Devices that play audio: the Screen(s) in screen mode, every player in remote mode (M7). */
  private audioMembers(): Member[] {
    return [...this.members.values()].filter((m) =>
      this.state.settings.mode === 'screen' ? m.role === 'screen' : true,
    );
  }

  private prepareAudio(round: number, trackId: string) {
    const deezerId = Number(trackId);
    const totalRounds = this.state.queue.length;
    const players = new Set(this.audioMembers().map((m) => m.socket.id));
    // A round can be prepared again with another song (ADR-014): wait for the new load.
    for (const m of this.members.values())
      m.audioLoadedRound = Math.min(m.audioLoadedRound, round - 1);
    for (const m of this.members.values()) {
      if (players.has(m.socket.id) && Number.isFinite(deezerId)) {
        m.socket.emit('round:intro', {
          round,
          totalRounds,
          audioUrl: `/audio/${this.tokens.issue(deezerId)}`,
        });
      } else {
        m.socket.emit('round:intro', { round, totalRounds });
      }
    }
    if (players.size === 0) queueMicrotask(() => this.dispatch({ type: 'AUDIO_LOADED', round }));
  }

  /**
   * ADR-015: the round's judge (and nobody else) gets the song and a one-use audio url to
   * listen to it on their phone.
   */
  sendJudgeTrack(playerId: string | null) {
    const r = this.state.round;
    if (!playerId || !r || r.judgeId !== playerId) return;
    if (this.state.phase === 'LOBBY' || this.state.phase === 'GAME_OVER') return;
    const deezerId = Number(r.track.id);
    for (const socket of this.socketsOf(playerId)) {
      socket.emit('judge:track', {
        round: r.index + 1,
        track: publicTrack(r.track),
        ...(Number.isFinite(deezerId) ? { audioUrl: `/audio/${this.tokens.issue(deezerId)}` } : {}),
      });
    }
  }

  onAudioLoaded(member: Member, round: number) {
    member.audioLoadedRound = round;
    const audio = this.audioMembers();
    // Screen mode: wait for the Screen(s). Remote mode (M7): 80 % of devices.
    const loaded = audio.filter((m) => m.audioLoadedRound >= round).length;
    const needed =
      this.state.settings.mode === 'screen' ? audio.length : Math.ceil(audio.length * 0.8);
    if (loaded >= needed) this.dispatch({ type: 'AUDIO_LOADED', round });
  }

  // --- members ---------------------------------------------------------------

  socketsOf(playerId: string): GameSocket[] {
    return [...this.members.values()].filter((m) => m.playerId === playerId).map((m) => m.socket);
  }

  addMember(
    socket: GameSocket,
    role: Member['role'],
    playerId: string | null,
    isHost: boolean,
  ): Member {
    const member: Member = {
      socket,
      role,
      playerId,
      isHost,
      audioUnlocked: false,
      audioLoadedRound: 0,
      lastBuzzSeq: -1,
      latency: new LatencyTracker(),
    };
    // One live socket per player: a newer tab replaces the older one.
    if (playerId) {
      for (const old of this.socketsOf(playerId)) {
        if (old.id === socket.id) continue;
        this.members.delete(old.id);
        old.emit('error', errorPayload('REPLACED'));
        void old.leave(this.code);
        void old.leave(this.audioRoom);
      }
    }
    this.members.set(socket.id, member);
    void socket.join(this.code);
    if (role === 'screen' || this.state.settings.mode === 'remote')
      void socket.join(this.audioRoom);
    if (isHost && playerId) this.hostPlayerId = playerId;
    this.emptySince = null;
    return member;
  }

  removeMember(socketId: string) {
    const m = this.members.get(socketId);
    if (!m) return;
    this.members.delete(socketId);
    void m.socket.leave(this.code);
    void m.socket.leave(this.audioRoom);
    if (m.playerId && this.socketsOf(m.playerId).length === 0) {
      this.dispatch({ type: 'PLAYER_CONNECTION', playerId: m.playerId, connected: false });
    }
    if (this.members.size === 0) this.emptySince = Date.now();
    this.queueSnapshot();
  }

  issuePlayer(): { playerId: string; playerToken: string } {
    const playerId = randomId();
    const playerToken = randomToken();
    this.playerTokens.set(playerToken, playerId);
    return { playerId, playerToken };
  }

  /** A fresh token for an existing player; the old ones stop working (rejoin by name). */
  reissueToken(playerId: string): string {
    for (const [t, id] of this.playerTokens) if (id === playerId) this.playerTokens.delete(t);
    const playerToken = randomToken();
    this.playerTokens.set(playerToken, playerId);
    return playerToken;
  }

  /** The active player with this display name (case, accents and spaces ignored). */
  playerByName(name: string) {
    const key = nameKey(name);
    return this.state.players.find((p) => !p.left && nameKey(p.name) === key) ?? null;
  }

  forgetToken(token: string) {
    this.playerTokens.delete(token);
  }

  playerIdForToken(token: string | undefined): string | null {
    return token ? (this.playerTokens.get(token) ?? null) : null;
  }

  tokenOf(playerId: string): string | null {
    for (const [t, id] of this.playerTokens) if (id === playerId) return t;
    return null;
  }

  hasPlayer(playerId: string): boolean {
    return this.state.players.some((p) => p.id === playerId && !p.left);
  }

  // --- state out ---------------------------------------------------------------

  snapshot(): PublicRoomState {
    const screens = [...this.members.values()].filter((m) => m.role === 'screen');
    const now = Date.now();
    return {
      ...toPublicState(this.state, now),
      code: this.code,
      hostPlayerId: this.hostPlayerId,
      screens: {
        connected: screens.length,
        audioReady: screens.filter((s) => s.audioUnlocked).length,
      },
      serverNow: now,
    };
  }

  queueSnapshot() {
    if (this.snapshotQueued || this.destroyed) return;
    this.snapshotQueued = true;
    queueMicrotask(() => {
      this.snapshotQueued = false;
      if (!this.destroyed) this.ns.to(this.code).emit('room:snapshot', this.snapshot());
    });
  }

  error(socket: GameSocket, code: ErrorCode) {
    socket.emit('error', errorPayload(code));
  }

  destroy() {
    this.destroyed = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const m of this.members.values()) {
      void m.socket.leave(this.code);
      void m.socket.leave(this.audioRoom);
    }
    this.members.clear();
  }
}

function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
