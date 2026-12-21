import { normalizeTitle } from './normalize';
import { tokenJaroWinkler, tokenSetRatio } from './similarity';
import type { Verdict } from '../types/public-state';

export { normalizeTitle } from './normalize';
export { jaroWinkler, tokenJaroWinkler, tokenSetRatio, ratio } from './similarity';

/** SPEC §10.2 — changing these requires an ADR. */
export const MATCH_THRESHOLDS = { correct: 0.85, doubtful: 0.6 } as const;

/**
 * ADR-008: an answer much shorter than the title ("ella" for "Ella No Es Tuya") never scores
 * "correct" on its own: it is capped just below the threshold so the group votes on it.
 */
export const MIN_COVERAGE_FOR_CORRECT = 0.7;
const SHORT_ANSWER_MAX_LEN = 3;

export interface MatchTarget {
  title: string;
  artist?: string | undefined;
  aliases?: readonly string[] | undefined;
}

function scorePair(answer: string, candidate: string): number {
  if (!answer || !candidate) return 0;
  if (answer === candidate) return 1;
  let score = Math.max(tokenJaroWinkler(answer, candidate), tokenSetRatio(answer, candidate));
  if (answer.length <= SHORT_ANSWER_MAX_LEN) {
    score = Math.min(score, MATCH_THRESHOLDS.doubtful - 0.01);
  } else if (answer.length < candidate.length * MIN_COVERAGE_FOR_CORRECT) {
    score = Math.min(score, MATCH_THRESHOLDS.correct - 0.01);
  }
  return score;
}

/** Best similarity of a typed answer against the title and its aliases, in [0, 1]. */
export function scoreAnswer(rawAnswer: string, target: MatchTarget): number {
  const answer = normalizeTitle(rawAnswer);
  if (!answer) return 0;
  const variants = [answer];
  if (target.artist) {
    const artistTokens = new Set(normalizeTitle(target.artist).split(' ').filter(Boolean));
    const stripped = answer
      .split(' ')
      .filter((t) => !artistTokens.has(t))
      .join(' ');
    if (stripped && stripped !== answer) variants.push(stripped);
  }
  const candidates = [target.title, ...(target.aliases ?? [])].map(normalizeTitle).filter(Boolean);
  let best = 0;
  for (const v of variants) for (const c of candidates) best = Math.max(best, scorePair(v, c));
  return best;
}

export function classifyAnswer(
  rawAnswer: string,
  target: MatchTarget,
): { verdict: Verdict; score: number } {
  const score = scoreAnswer(rawAnswer, target);
  const verdict: Verdict =
    score >= MATCH_THRESHOLDS.correct
      ? 'correct'
      : score >= MATCH_THRESHOLDS.doubtful
        ? 'doubtful'
        : 'wrong';
  return { verdict, score };
}

/** Symmetric title/artist similarity used by the music resolver (no answer caps). */
export function titleSimilarity(a: string, b: string): number {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  return Math.max(tokenJaroWinkler(na, nb), tokenJaroWinkler(nb, na), tokenSetRatio(na, nb));
}
