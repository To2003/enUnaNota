import type { ResolveResponse, TrackCandidate } from '@lasaco/shared';
import { GAME_SERVER_URL } from './env';

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${GAME_SERVER_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  resolve: (input: string) => post<ResolveResponse>('/resolve', { input }),
  confirm: (deezerId: number) => post<{ track: TrackCandidate }>('/resolve/confirm', { deezerId }),
  previewUrl: async (deezerId: number) => {
    const { audioUrl } = await post<{ audioUrl: string }>('/resolve/preview', { deezerId });
    return `${GAME_SERVER_URL}${audioUrl}`;
  },
};
