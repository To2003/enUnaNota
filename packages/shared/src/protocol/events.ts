import { z } from 'zod';
import { matchSettingsSchema } from '../types/settings';
import type {
  PublicRoomState,
  PublicTrack,
  RoundMethod,
  Standing,
  Verdict,
  VoteKind,
  Phase,
} from '../types/public-state';
import type { ErrorCode } from './errors';

// ---------------------------------------------------------------------------
// Client → Server payloads (SPEC §11.1). Everything is validated with zod.
// ---------------------------------------------------------------------------

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{6}$/);

export const avatarSchema = z.object({
  emoji: z.string().min(1).max(8),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const displayNameSchema = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^[^<>]*$/);

const tokenSchema = z.string().min(16).max(64);

export const roomSourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('links'), text: z.string().min(1).max(20000) }),
  z.object({
    type: z.literal('tracks'),
    deezerIds: z.array(z.number().int().positive()).min(1).max(200),
  }),
]);
export type RoomSource = z.infer<typeof roomSourceSchema>;

export const clientSchemas = {
  'room:create': z.object({
    settings: z.unknown().optional(),
    source: roomSourceSchema,
    /** Rebuild a room lost in a server restart under the same code (ADR-012). */
    restore: z.object({ code: roomCodeSchema, hostToken: tokenSchema }).optional(),
  }),
  'room:join': z.object({
    code: roomCodeSchema,
    role: z.enum(['player', 'screen']),
    displayName: displayNameSchema.optional(),
    avatar: avatarSchema.optional(),
    playerToken: tokenSchema.optional(),
    hostToken: tokenSchema.optional(),
  }),
  'room:leave': z.object({}).optional(),
  'room:add_tracks': z.object({
    deezerIds: z.array(z.number().int().positive()).min(1).max(50),
  }),
  'audio:ready': z.object({ unlocked: z.boolean() }),
  'audio:loaded': z.object({ round: z.number().int().min(1) }),
  'time:ping': z.object({ t0: z.number() }),
  'host:start': z.object({ skipPlayed: z.boolean().optional() }).optional(),
  'host:rematch': z.object({}).optional(),
  'host:pause': z.object({}).optional(),
  'host:resume': z.object({}).optional(),
  'host:skip': z.object({}).optional(),
  'host:next': z.object({}).optional(),
  'host:kick': z.object({ playerId: z.string().min(1).max(64) }),
  buzz: z.object({ clientSeq: z.number().int().min(0) }),
  'answer:typed': z.object({ text: z.string().trim().min(1).max(80) }),
  'answer:hum': z.object({}).optional(),
  'vote:cast': z.object({ value: z.enum(['yes', 'no', 'unsure']) }),
  'host:judge': z.object({
    mode: z.enum(['none', 'rotate', 'fixed']),
    playerId: z.string().min(1).max(64).nullable().optional(),
  }),
  'judge:verdict': z.object({ value: z.enum(['yes', 'no']) }),
  'round:ready': z.object({}).optional(),
} as const;

export type ClientEventName = keyof typeof clientSchemas;
export type ClientPayload<E extends ClientEventName> = z.infer<(typeof clientSchemas)[E]>;

export { matchSettingsSchema };

// ---------------------------------------------------------------------------
// Acks
// ---------------------------------------------------------------------------

export type AckError = { ok: false; code: ErrorCode; message: string };
export type CreateAck =
  { ok: true; code: string; hostToken: string; trackCount: number } | AckError;
export type JoinAck =
  | {
      ok: true;
      playerId: string | null;
      playerToken: string | null;
      role: 'player' | 'screen';
      isHost: boolean;
      snapshot: PublicRoomState;
    }
  | AckError;
export type SimpleAck = { ok: true } | AckError;
export type PingAck = { t0: number; ts: number };

type Ack<T> = (res: T) => void;

export interface ClientToServerEvents {
  hello: (ack: Ack<{ ok: true; serverNow: number }>) => void;
  'room:create': (p: ClientPayload<'room:create'>, ack: Ack<CreateAck>) => void;
  'room:join': (p: ClientPayload<'room:join'>, ack: Ack<JoinAck>) => void;
  'room:leave': (p?: ClientPayload<'room:leave'>) => void;
  'room:add_tracks': (p: ClientPayload<'room:add_tracks'>, ack: Ack<SimpleAck>) => void;
  'audio:ready': (p: ClientPayload<'audio:ready'>) => void;
  'audio:loaded': (p: ClientPayload<'audio:loaded'>) => void;
  'time:ping': (p: ClientPayload<'time:ping'>, ack: Ack<PingAck>) => void;
  'host:start': (p?: ClientPayload<'host:start'>, ack?: Ack<SimpleAck>) => void;
  'host:rematch': (p?: object, ack?: Ack<SimpleAck>) => void;
  'host:pause': (p?: object, ack?: Ack<SimpleAck>) => void;
  'host:resume': (p?: object, ack?: Ack<SimpleAck>) => void;
  'host:skip': (p?: object, ack?: Ack<SimpleAck>) => void;
  'host:next': (p?: object, ack?: Ack<SimpleAck>) => void;
  'host:kick': (p: ClientPayload<'host:kick'>, ack?: Ack<SimpleAck>) => void;
  buzz: (p: ClientPayload<'buzz'>) => void;
  'answer:typed': (p: ClientPayload<'answer:typed'>) => void;
  'answer:hum': (p?: object) => void;
  'vote:cast': (p: ClientPayload<'vote:cast'>) => void;
  'round:ready': (p?: object) => void;
  'host:judge': (p: ClientPayload<'host:judge'>, ack?: Ack<SimpleAck>) => void;
  'judge:verdict': (p: ClientPayload<'judge:verdict'>) => void;
}

// ---------------------------------------------------------------------------
// Server → Client (SPEC §11.2)
// ---------------------------------------------------------------------------

export interface ServerPayloads {
  'room:snapshot': PublicRoomState;
  'room:phase': {
    phase: Phase;
    round: number;
    totalRounds: number;
    level: number;
    deadlineAt: number | null;
  };
  'round:intro': { round: number; totalRounds: number; audioUrl?: string };
  /** level = null means the reveal playback (CU-21: ~5 s more of the preview). */
  'snippet:play': {
    round: number;
    level: number | null;
    durationMs: number;
    startAt: number;
    offsetMs: number;
  };
  'snippet:stop': { at: number };
  'buzz:open': { lockedPlayerIds: string[] };
  'buzz:won': { playerId: string; reactionMs: number };
  'answer:typed_result': { playerId: string; verdict: Verdict; text: string };
  'vote:open': {
    kind: VoteKind;
    subjectId: string;
    eligibleIds: string[];
    deadlineAt: number | null;
    typedText?: string;
    answer?: PublicTrack;
  };
  'vote:update': { yes: number; no: number; unsure: number; eligible: number };
  'vote:result': {
    approved: boolean;
    yes: number;
    no: number;
    unsure: number;
    kind: VoteKind;
    subjectId: string;
    /** Who settled it: the group's votes or the judge (ADR-015). */
    decidedBy: 'group' | 'judge';
  };
  /** Only to the round's judge (ADR-015): the song in play and a one-use audio url. */
  'judge:track': { round: number; track: PublicTrack; audioUrl?: string };
  'round:reveal': {
    round: number;
    track: PublicTrack;
    addedBy: string | null;
    winnerId: string | null;
    method: RoundMethod;
    pointsAwarded: number;
    scores: Record<string, number>;
  };
  'game:over': { podium: Standing[]; scores: Standing[]; matchId?: string };
  error: { code: ErrorCode; message: string };
}

export type ServerEventName = keyof ServerPayloads;

export type ServerToClientEvents = {
  [K in ServerEventName]: (payload: ServerPayloads[K]) => void;
} & {
  /** Server-initiated latency probe (SPEC §9): the client acks immediately. */
  'time:probe': (payload: { ts: number }, ack: () => void) => void;
};

export type ServerMessage = {
  [K in ServerEventName]: { event: K; payload: ServerPayloads[K] };
}[ServerEventName];
