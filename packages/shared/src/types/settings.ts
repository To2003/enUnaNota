import { z } from 'zod';

const levels = z.array(z.number().int().min(300).max(15000)).min(1).max(6);

/** SPEC §3.2 */
export const matchSettingsSchema = z
  .object({
    mode: z.enum(['screen', 'remote']).default('screen'),
    songCount: z.number().int().min(3).max(50).default(10),
    snippetLevelsMs: levels.default([1000, 2000, 4000, 8000]),
    progressiveSnippets: z.boolean().default(true),
    pointsByLevel: z.array(z.number().int().min(0).max(10)).min(1).max(6).default([3, 2, 1, 1]),
    speedBonus: z.boolean().default(false),
    wrongPenalty: z.number().int().min(0).max(2).default(0),
    ownSongsLocked: z.boolean().default(true),
    answerTimeMs: z.number().int().min(5000).max(30000).default(15000),
    voteTimeMs: z.number().int().min(5000).max(30000).default(12000),
    extendAfterMs: z.number().int().min(2000).max(15000).default(5000),
    giveUpAfterMs: z.number().int().min(3000).max(20000).default(8000),
    allowTyping: z.boolean().default(true),
    allowHumming: z.boolean().default(true),
    revealMs: z.number().int().min(3000).max(15000).default(6000),
    /**
     * ADR-015: who settles hums and doubtful answers. none = the group votes; rotate = a
     * different player each round (whoever added the song if they are here); fixed = judgeId.
     */
    judgeMode: z.enum(['none', 'rotate', 'fixed']).default('none'),
    judgeId: z.string().min(1).max(64).nullable().default(null),
  })
  .refine((s) => s.pointsByLevel.length === s.snippetLevelsMs.length, {
    message: 'pointsByLevel must have the same length as snippetLevelsMs',
    path: ['pointsByLevel'],
  })
  .refine((s) => s.allowTyping || s.allowHumming, {
    message: 'allowTyping or allowHumming must be true',
    path: ['allowTyping'],
  });

export type MatchSettings = z.infer<typeof matchSettingsSchema>;
export type MatchSettingsInput = z.input<typeof matchSettingsSchema>;

export const DEFAULT_SETTINGS: MatchSettings = matchSettingsSchema.parse({});

export function parseSettings(input: unknown): MatchSettings {
  return matchSettingsSchema.parse(input ?? {});
}
