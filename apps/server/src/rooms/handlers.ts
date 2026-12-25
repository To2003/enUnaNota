import {
  clientSchemas,
  errorPayload,
  matchSettingsSchema,
  type AckError,
  type ClientEventName,
  type ClientPayload,
  type ErrorCode,
} from '@lasaco/shared';
import type { MusicService } from '../music';
import { RateLimiter } from '../http/rate-limit';
import type { Room, Member } from './Room';
import type { RoomManager } from './RoomManager';
import { isNameAllowed } from './names';
import type { GameNamespace, GameSocket, Logger } from './types';

export interface HandlerOptions {
  /** Latency probe period after the initial burst (SPEC §9). */
  probeIntervalMs: number;
  /** Screen mode needs a Screen connected to start. */
  requireScreen: boolean;
}

const ackError = (code: ErrorCode): AckError => ({ ok: false, ...errorPayload(code) });
const MAX_LOBBY_TRACKS_PER_PLAYER = 50;

type Ack = ((res: unknown) => void) | undefined;

export function registerGameHandlers(
  ns: GameNamespace,
  rooms: RoomManager,
  music: MusicService,
  log: Logger,
  opts: HandlerOptions,
) {
  const createLimit = new RateLimiter(5, 60_000);

  ns.on('connection', (socket: GameSocket) => {
    let room: Room | null = null;
    let member: Member | null = null;
    const ip =
      (socket.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
      socket.handshake.address;
    const buzzLimit = new RateLimiter(5, 1000);
    const pingLimit = new RateLimiter(10, 1000);
    const voteLimit = new RateLimiter(5, 1000);

    // --- latency probes (server-measured, cannot be faked by the client) ---------
    let probes = 0;
    let probeTimer: NodeJS.Timeout | null = null;
    const probe = () => {
      const sent = Date.now();
      socket.timeout(3000).emit('time:probe', { ts: sent }, (err: Error | null) => {
        if (!err) member?.latency.addRtt(Date.now() - sent);
      });
      probes++;
      probeTimer = setTimeout(probe, probes < 5 ? 150 : opts.probeIntervalMs);
    };
    probe();

    /** Validates the payload with zod; answers BAD_PAYLOAD otherwise. */
    function on<E extends ClientEventName>(
      event: E,
      handler: (payload: ClientPayload<E>, ack: Ack) => void | Promise<void>,
    ) {
      socket.on(
        event as never,
        (async (...args: unknown[]) => {
          const ack = typeof args.at(-1) === 'function' ? (args.at(-1) as Ack) : undefined;
          const raw = typeof args[0] === 'function' ? undefined : args[0];
          const parsed = clientSchemas[event].safeParse(raw);
          if (!parsed.success) {
            socket.emit('error', errorPayload('BAD_PAYLOAD'));
            ack?.(ackError('BAD_PAYLOAD'));
            return;
          }
          try {
            await handler(parsed.data as ClientPayload<E>, ack);
          } catch (err) {
            log.error({ roomCode: room?.code, event, err: String(err) }, 'handler failed');
            ack?.(ackError('BAD_PAYLOAD'));
          }
        }) as never,
      );
    }

    function requireHost(ack: Ack): Room | null {
      if (!room || !member) {
        ack?.(ackError('NOT_IN_ROOM'));
        return null;
      }
      if (!member.isHost) {
        socket.emit('error', errorPayload('NOT_HOST'));
        ack?.(ackError('NOT_HOST'));
        return null;
      }
      return room;
    }

    function hostAction(ack: Ack, run: (r: Room) => ReturnType<Room['dispatch']>) {
      const r = requireHost(ack);
      if (!r) return;
      const effects = run(r);
      const err = effects.find((e) => e.type === 'error');
      ack?.(err && err.type === 'error' ? ackError(err.code) : { ok: true });
    }

    socket.on('hello', (ack) => {
      if (typeof ack === 'function') ack({ ok: true, serverNow: Date.now() });
    });

    on('time:ping', ({ t0 }, ack) => {
      if (!pingLimit.take('ping')) return;
      ack?.({ t0, ts: Date.now() });
    });

    on('room:create', async ({ settings, source, restore }, ack) => {
      if (!createLimit.take(ip)) return ack?.(ackError('RATE_LIMITED'));
      // ADR-012: only whoever holds the code's host token may take that code back.
      const sameCode =
        restore && rooms.isHostToken(restore.code, restore.hostToken) ? restore.code : undefined;
      const alive = sameCode ? rooms.get(sameCode) : undefined;
      if (alive) {
        return ack?.({
          ok: true,
          code: alive.code,
          hostToken: alive.hostToken,
          trackCount: alive.state.pool.length,
        });
      }
      const parsedSettings = matchSettingsSchema.safeParse(settings ?? {});
      if (!parsedSettings.success) return ack?.(ackError('BAD_PAYLOAD'));
      let ids: number[];
      if (source.type === 'tracks') {
        ids = source.deezerIds;
      } else {
        const items = await music.resolver.resolve(source.text);
        ids = items.flatMap((i) => (i.status === 'ok' && i.track ? [i.track.deezerId] : []));
      }
      const tracks = await music.resolver.getEngineTracks(ids);
      if (!tracks.length) return ack?.(ackError('NO_TRACKS'));
      const created = rooms.create(parsedSettings.data, tracks, sameCode);
      if (!created) return ack?.(ackError('RATE_LIMITED'));
      ack?.({
        ok: true,
        code: created.code,
        hostToken: created.hostToken,
        trackCount: tracks.length,
      });
    });

    on('room:join', (p, ack) => {
      const target = rooms.get(p.code);
      if (!target) return ack?.(ackError('ROOM_NOT_FOUND'));
      if (room && member) room.removeMember(socket.id);
      const isHost = !!p.hostToken && rooms.isHostToken(target.code, p.hostToken);

      if (p.role === 'screen') {
        member = target.addMember(socket, 'screen', null, isHost);
        room = target;
        target.queueSnapshot();
        log.info({ roomCode: target.code, event: 'room:join', role: 'screen' }, 'screen joined');
        return ack?.({
          ok: true,
          playerId: null,
          playerToken: null,
          role: 'screen',
          isHost,
          snapshot: target.snapshot(),
        });
      }

      // Reconnection with the same token keeps the place (SPEC §11.3).
      let playerId = target.playerIdForToken(p.playerToken);
      let playerToken = playerId ? (p.playerToken ?? null) : null;
      if (playerId && target.kicked.has(playerId)) return ack?.(ackError('KICKED'));
      if (playerId && !target.hasPlayer(playerId)) {
        target.forgetToken(p.playerToken ?? '');
        playerId = null;
        playerToken = null;
      }
      // Lost token (tab closed, another browser): the same name takes the place back, so the
      // player is not duplicated and can return mid-game with their score (ADR-010).
      if (!playerId && p.displayName) {
        const same = target.playerByName(p.displayName);
        if (same && target.kicked.has(same.id)) return ack?.(ackError('KICKED'));
        if (same?.connected) return ack?.(ackError('NAME_TAKEN'));
        if (same) {
          playerId = same.id;
          playerToken = target.reissueToken(same.id);
        }
      }
      if (playerId) {
        target.dispatch({ type: 'PLAYER_CONNECTION', playerId, connected: true });
      } else {
        if (!p.displayName || !isNameAllowed(p.displayName)) return ack?.(ackError('BAD_NAME'));
        const issued = target.issuePlayer();
        const fx = target.dispatch({
          type: 'PLAYER_JOIN',
          player: {
            id: issued.playerId,
            name: p.displayName,
            avatar: p.avatar ?? { emoji: '🎵', color: '#7C3AED' },
          },
        });
        const err = fx.find((e) => e.type === 'error');
        if (err && err.type === 'error') {
          target.forgetToken(issued.playerToken);
          return ack?.(ackError(err.code));
        }
        playerId = issued.playerId;
        playerToken = issued.playerToken;
      }
      member = target.addMember(socket, 'player', playerId, isHost);
      room = target;
      target.queueSnapshot();
      log.info({ roomCode: target.code, event: 'room:join', role: 'player' }, 'player joined');
      ack?.({
        ok: true,
        playerId,
        playerToken,
        role: 'player',
        isHost,
        snapshot: target.snapshot(),
      });
      // A judge who comes back needs the song again (ADR-015).
      target.sendJudgeTrack(playerId);
    });

    on('room:leave', () => {
      if (!room || !member) return;
      const { playerId } = member;
      const r = room;
      r.removeMember(socket.id);
      if (playerId) {
        const token = r.tokenOf(playerId);
        if (token) r.forgetToken(token);
        r.dispatch({ type: 'PLAYER_REMOVE', playerId });
      }
      room = null;
      member = null;
    });

    on('room:add_tracks', async ({ deezerIds }, ack) => {
      if (!room || !member?.playerId) return ack?.(ackError('NOT_IN_ROOM'));
      if (room.state.phase !== 'LOBBY') return ack?.(ackError('WRONG_PHASE'));
      const used = room.addedByPlayer.get(member.playerId) ?? 0;
      const allowed = deezerIds.slice(0, Math.max(0, MAX_LOBBY_TRACKS_PER_PLAYER - used));
      if (!allowed.length) return ack?.(ackError('RATE_LIMITED'));
      const tracks = await music.resolver.getEngineTracks(allowed, member.playerId);
      if (!room) return;
      room.addedByPlayer.set(member.playerId, used + tracks.length);
      const fx = room.dispatch({ type: 'ADD_TRACKS', tracks });
      const err = fx.find((e) => e.type === 'error');
      ack?.(err && err.type === 'error' ? ackError(err.code) : { ok: true });
    });

    on('audio:ready', ({ unlocked }) => {
      if (!member || !room) return;
      member.audioUnlocked = unlocked;
      room.queueSnapshot();
    });

    on('audio:loaded', ({ round }) => {
      if (room && member) room.onAudioLoaded(member, round);
    });

    on('host:start', (p, ack) => {
      const r = requireHost(ack);
      if (!r) return;
      const screens = [...r.members.values()].filter((m) => m.role === 'screen');
      if (opts.requireScreen && r.state.settings.mode === 'screen' && screens.length === 0) {
        socket.emit('error', errorPayload('NO_SCREEN'));
        return ack?.(ackError('NO_SCREEN'));
      }
      hostAction(ack, (room) =>
        room.dispatch({ type: 'START', skipPlayed: p?.skipPlayed ?? false }, socket),
      );
    });
    on('host:rematch', (_p, ack) =>
      hostAction(ack, (r) => r.dispatch({ type: 'REMATCH' }, socket)),
    );
    on('host:pause', (_p, ack) => hostAction(ack, (r) => r.dispatch({ type: 'PAUSE' }, socket)));
    on('host:resume', (_p, ack) => hostAction(ack, (r) => r.dispatch({ type: 'RESUME' }, socket)));
    on('host:skip', (_p, ack) => hostAction(ack, (r) => r.dispatch({ type: 'SKIP' }, socket)));
    on('host:next', (_p, ack) => hostAction(ack, (r) => r.dispatch({ type: 'NEXT' }, socket)));
    on('host:kick', ({ playerId }, ack) =>
      hostAction(ack, (r) => {
        r.kicked.add(playerId);
        for (const s of r.socketsOf(playerId)) {
          s.emit('error', errorPayload('KICKED'));
          r.removeMember(s.id);
        }
        return r.dispatch({ type: 'PLAYER_REMOVE', playerId }, socket);
      }),
    );

    on('buzz', ({ clientSeq }) => {
      if (!room || !member?.playerId) return;
      if (!buzzLimit.take('buzz') || clientSeq <= member.lastBuzzSeq) return;
      member.lastBuzzSeq = clientSeq;
      room.dispatch(
        { type: 'BUZZ', playerId: member.playerId, latencyMs: member.latency.latencyMs },
        socket,
      );
    });

    on('answer:typed', ({ text }) => {
      if (room && member?.playerId)
        room.dispatch({ type: 'ANSWER_TYPED', playerId: member.playerId, text }, socket);
    });

    on('answer:hum', () => {
      if (room && member?.playerId)
        room.dispatch({ type: 'ANSWER_HUM', playerId: member.playerId }, socket);
    });

    on('vote:cast', ({ value }) => {
      if (!room || !member?.playerId || !voteLimit.take('vote')) return;
      room.dispatch({ type: 'VOTE', playerId: member.playerId, value }, socket);
    });

    on('host:judge', ({ mode, playerId }, ack) =>
      hostAction(ack, (r) =>
        r.dispatch({ type: 'SET_JUDGE', mode, judgeId: playerId ?? null }, socket),
      ),
    );

    on('judge:verdict', ({ value }) => {
      if (!room || !member || !voteLimit.take('vote')) return;
      room.dispatch(
        { type: 'JUDGE_VERDICT', playerId: member.playerId, asHost: member.isHost, value },
        socket,
      );
    });

    on('round:ready', () => {
      if (!room || !member?.playerId || !voteLimit.take('vote')) return;
      room.dispatch({ type: 'READY', playerId: member.playerId }, socket);
    });

    socket.on('disconnect', () => {
      if (probeTimer) clearTimeout(probeTimer);
      if (room) room.removeMember(socket.id);
      room = null;
      member = null;
    });
  });
}
