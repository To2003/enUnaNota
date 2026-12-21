'use client';
import type { CreateAck, MatchSettingsInput } from '@lasaco/shared';
import { getSocket } from './socket';
import { storage } from './storage';

export async function createRoom(
  deezerIds: number[],
  settings: MatchSettingsInput,
  /** Rebuild a room lost in a server restart under the same code (ADR-012). */
  restore?: { code: string; hostToken: string },
): Promise<CreateAck> {
  const { socket } = getSocket();
  if (!socket.connected) socket.connect();
  try {
    const ack = await socket.timeout(20000).emitWithAck('room:create', {
      settings,
      source: { type: 'tracks', deezerIds },
      ...(restore ? { restore } : {}),
    });
    if (ack.ok) {
      storage.setHostToken(ack.code, ack.hostToken);
      storage.setRecipe(ack.code, { deezerIds, settings });
    }
    return ack;
  } catch {
    return { ok: false, code: 'RESOLVE_FAILED', message: 'timeout' };
  }
}
