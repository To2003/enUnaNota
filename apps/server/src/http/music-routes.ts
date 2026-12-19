import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ResolveResponse } from '@lasaco/shared';
import type { MusicService } from '../music';
import { RateLimiter } from './rate-limit';

const resolveBody = z.object({ input: z.string().min(1).max(20000) });
const confirmBody = z.object({
  deezerId: z.number().int().positive(),
  spotifyId: z.string().max(40).optional(),
  groupId: z.string().max(64).optional(),
});
const previewBody = z.object({ deezerId: z.number().int().positive() });

export function registerMusicRoutes(app: FastifyInstance, music: MusicService) {
  const resolveLimit = new RateLimiter(30, 60_000);
  const previewLimit = new RateLimiter(60, 60_000);

  app.post('/resolve', async (req, reply) => {
    // TODO(M5): require the Supabase access token and limit per user instead of per ip.
    if (!resolveLimit.take(req.ip)) return reply.code(429).send({ code: 'RATE_LIMITED' });
    const body = resolveBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ code: 'BAD_PAYLOAD' });
    const items = await music.resolver.resolve(body.data.input);
    const res: ResolveResponse = { items };
    return res;
  });

  /** M2: returns the track. M5: upserts `tracks` + `group_tracks` with the service role. */
  app.post('/resolve/confirm', async (req, reply) => {
    const body = confirmBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ code: 'BAD_PAYLOAD' });
    const track = await music.resolver.getTrackCandidate(body.data.deezerId);
    if (!track) return reply.code(404).send({ code: 'NOT_FOUND' });
    return { track };
  });

  /** "▶ escuchar preview" for whoever is adding a song (they already know which one it is). */
  app.post('/resolve/preview', async (req, reply) => {
    if (!previewLimit.take(req.ip)) return reply.code(429).send({ code: 'RATE_LIMITED' });
    const body = previewBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ code: 'BAD_PAYLOAD' });
    return { audioUrl: `/audio/${music.tokens.issue(body.data.deezerId)}` };
  });

  app.get<{ Params: { token: string } }>('/audio/:token', async (req, reply) => {
    const deezerId = music.tokens.consume(req.params.token);
    if (deezerId === null) return reply.code(404).send({ code: 'NOT_FOUND' });
    const audio = await music.audio.load(deezerId);
    if (!audio) return reply.code(404).send({ code: 'NOT_FOUND' });
    return reply
      .header('content-type', audio.contentType)
      .header('cache-control', 'no-store')
      .send(Buffer.from(audio.bytes));
  });

  /** Quick packs (CU-32) arrive in M8. */
  app.get('/packs', async () => ({ packs: [] }));
}
