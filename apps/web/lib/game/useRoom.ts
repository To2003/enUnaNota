'use client';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Avatar, ErrorCode, JoinAck, JudgeMode, VoteValue } from '@lasaco/shared';
import { getSocket } from './socket';
import { pushMoment, useGame } from './store';
import { storage } from './storage';

interface JoinRequest {
  displayName?: string;
  avatar?: Avatar;
}

/**
 * Connects this tab to a room as player or screen, keeps the store in sync and rejoins
 * automatically after a reconnection with the stored playerToken (SPEC §11.3).
 */
export function useRoom(code: string, role: 'player' | 'screen') {
  const joined = useRef<JoinRequest | null>(null);
  const seq = useRef(0);

  const join = useCallback(
    async (req: JoinRequest = {}) => {
      const { socket } = getSocket();
      useGame.setState({ status: joined.current ? 'reconnecting' : 'joining', error: null });
      let ack: JoinAck;
      try {
        ack = await socket.timeout(8000).emitWithAck('room:join', {
          code,
          role,
          playerToken: role === 'player' ? storage.playerToken(code) : undefined,
          hostToken: storage.hostToken(code),
          ...req,
        });
      } catch {
        useGame.setState({ status: 'error', error: { code: 'UNKNOWN', message: 'timeout' } });
        return false;
      }
      if (!ack.ok) {
        // We were in this room and it is gone: the server restarted. Wait for the host to
        // rebuild it under the same code (ADR-012) instead of giving up.
        if (ack.code === 'ROOM_NOT_FOUND' && wasHere(code, role, joined.current)) {
          joined.current = rejoinRequest(role, joined.current);
          useGame.setState({ status: 'lost', error: null, snapshot: null });
          return false;
        }
        if (ack.code === 'BAD_NAME' || ack.code === 'KICKED') storage.clearPlayerToken(code);
        // A token-only rejoin that the server no longer knows: just show the join form.
        if (ack.code === 'BAD_NAME' && !req.displayName) {
          useGame.setState({ status: 'idle', error: null });
          return false;
        }
        useGame.setState({ status: 'error', error: { code: ack.code, message: ack.message } });
        return false;
      }
      if (ack.playerToken) storage.setPlayerToken(code, ack.playerToken);
      joined.current = req;
      useGame.setState({
        code,
        role: ack.role,
        playerId: ack.playerId,
        isHost: ack.isHost,
        snapshot: ack.snapshot,
        status: 'joined',
        error: null,
      });
      return true;
    },
    [code, role],
  );

  useEffect(() => {
    const { socket } = getSocket();
    useGame.setState({ connected: socket.connected });
    const onConnect = () => {
      useGame.setState({ connected: true });
      // Rejoin after a drop, or join right away when we already have a token.
      if (joined.current) void join(joined.current);
      else if (role === 'screen' || storage.playerToken(code)) void join();
    };
    const onDisconnect = () => useGame.setState({ connected: false });
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:snapshot', (snapshot) => useGame.setState({ snapshot }));
    socket.on('buzz:won', (payload) => pushMoment({ type: 'buzz:won', payload }));
    socket.on('answer:typed_result', (payload) =>
      pushMoment({ type: 'answer:typed_result', payload }),
    );
    socket.on('vote:open', () => useGame.setState({ myVote: null }));
    socket.on('vote:result', (payload) => pushMoment({ type: 'vote:result', payload }));
    socket.on('judge:track', (judgeTrack) => useGame.setState({ judgeTrack }));
    socket.on('round:reveal', (payload) => pushMoment({ type: 'round:reveal', payload }));
    socket.on('error', ({ code: errCode, message }) => {
      if (errCode === 'KICKED' || errCode === 'REPLACED') {
        joined.current = null;
        useGame.setState({ status: 'error', error: { code: errCode, message } });
      } else {
        useGame.setState({ error: { code: errCode, message } });
      }
    });
    if (socket.connected) onConnect();
    // While the room is lost, knock again every few seconds.
    const retry = setInterval(() => {
      if (useGame.getState().status === 'lost' && socket.connected) void join(joined.current ?? {});
    }, LOST_RETRY_MS);
    return () => {
      clearInterval(retry);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      for (const e of [
        'room:snapshot',
        'buzz:won',
        'answer:typed_result',
        'vote:open',
        'vote:result',
        'judge:track',
        'round:reveal',
        'error',
      ] as const) {
        socket.off(e);
      }
    };
  }, [code, role, join]);

  // Stable identity: screens subscribe audio handlers with these callbacks.
  const actions = useMemo(
    () => ({
      buzz: () => getSocket().socket.emit('buzz', { clientSeq: ++seq.current }),
      typed: (text: string) => getSocket().socket.emit('answer:typed', { text }),
      hum: () => getSocket().socket.emit('answer:hum', {}),
      vote: (value: VoteValue) => {
        useGame.setState({ myVote: value });
        getSocket().socket.emit('vote:cast', { value });
      },
      ready: () => getSocket().socket.emit('round:ready', {}),
      judgeVerdict: (value: 'yes' | 'no') => getSocket().socket.emit('judge:verdict', { value }),
      audioReady: (unlocked: boolean) => getSocket().socket.emit('audio:ready', { unlocked }),
      audioLoaded: (round: number) => getSocket().socket.emit('audio:loaded', { round }),
      addTracks: (deezerIds: number[]) =>
        getSocket().socket.timeout(30000).emitWithAck('room:add_tracks', { deezerIds }),
      host: {
        start: (skipPlayed = false) =>
          getSocket().socket.timeout(5000).emitWithAck('host:start', { skipPlayed }),
        rematch: () => getSocket().socket.timeout(5000).emitWithAck('host:rematch', {}),
        pause: () => getSocket().socket.emit('host:pause', {}),
        resume: () => getSocket().socket.emit('host:resume', {}),
        skip: () => getSocket().socket.emit('host:skip', {}),
        next: () => getSocket().socket.emit('host:next', {}),
        kick: (playerId: string) => getSocket().socket.emit('host:kick', { playerId }),
        setJudge: (mode: JudgeMode, playerId: string | null = null) =>
          getSocket().socket.timeout(5000).emitWithAck('host:judge', { mode, playerId }),
      },
    }),
    [],
  );

  /** Try the lost room again right away (after the host rebuilt it). */
  const retryNow = useCallback(() => void join(joined.current ?? {}), [join]);

  return { join, actions, retryNow };
}

const LOST_RETRY_MS = 3000;

function wasHere(code: string, role: 'player' | 'screen', joined: JoinRequest | null) {
  return (
    !!joined || !!storage.hostToken(code) || (role === 'player' && !!storage.playerToken(code))
  );
}

/** A rebuilt room does not know our old token: come back by name (ADR-010/012). */
function rejoinRequest(role: 'player' | 'screen', joined: JoinRequest | null): JoinRequest {
  if (role === 'screen' || joined?.displayName) return joined ?? {};
  const profile = storage.profile();
  return profile ? { displayName: profile.name, avatar: profile.avatar } : (joined ?? {});
}

export function errorIsFatal(code: ErrorCode | 'UNKNOWN' | undefined) {
  return code === 'ROOM_NOT_FOUND' || code === 'KICKED' || code === 'REPLACED';
}
