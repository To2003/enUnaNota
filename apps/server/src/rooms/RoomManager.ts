import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { EngineConfig, EngineTrack, MatchSettings } from '@lasaco/shared';
import type { AudioTokenStore } from '../music/audio';
import { Room } from './Room';
import { randomRoomCode } from './names';
import type { GameNamespace, Logger } from './types';

export const ROOM_IDLE_TTL_MS = 10 * 60_000;
const MAX_ROOMS = 200;

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private readonly sweeper: NodeJS.Timeout;

  constructor(
    private readonly ns: GameNamespace,
    private readonly tokens: AudioTokenStore,
    private readonly log: Logger,
    private readonly engineConfig: Partial<EngineConfig> = {},
    private readonly secret: string = randomSecret(),
  ) {
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref();
  }

  /** The host token of a code is derived from it: it survives a restart (ADR-012). */
  hostTokenFor(code: string): string {
    return createHmac('sha256', this.secret)
      .update(`host:${code}`)
      .digest('base64url')
      .slice(0, 32);
  }

  isHostToken(code: string, token: string): boolean {
    const expected = Buffer.from(this.hostTokenFor(code));
    const given = Buffer.from(token);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  /** `code`: rebuild a lost room under the same code (the caller checked the host token). */
  create(settings: MatchSettings, tracks: EngineTrack[], code?: string): Room | null {
    if (this.rooms.size >= MAX_ROOMS) this.sweep();
    if (this.rooms.size >= MAX_ROOMS) return null;
    if (!code || this.rooms.has(code)) {
      code = randomRoomCode();
      while (this.rooms.has(code)) code = randomRoomCode();
    }
    const room = new Room(
      code,
      this.hostTokenFor(code),
      settings,
      tracks,
      this.ns,
      this.tokens,
      this.log,
      this.engineConfig,
    );
    this.rooms.set(code, room);
    this.log.info({ roomCode: code, event: 'room:create', tracks: tracks.length }, 'room created');
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  /** SPEC §11.3: a room without connections for 10 min is destroyed. */
  sweep(now = Date.now()) {
    for (const [code, room] of this.rooms) {
      if (room.emptySince !== null && now - room.emptySince > ROOM_IDLE_TTL_MS) {
        room.destroy();
        this.rooms.delete(code);
        this.log.info({ roomCode: code, event: 'room:destroy' }, 'room destroyed (idle)');
      }
    }
  }

  close() {
    clearInterval(this.sweeper);
    for (const room of this.rooms.values()) room.destroy();
    this.rooms.clear();
  }
}

function randomSecret() {
  return randomBytes(32).toString('hex');
}
