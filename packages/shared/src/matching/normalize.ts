const LEADING_ARTICLES = new Set(['el', 'la', 'los', 'las', 'the', 'a', 'an']);

/** SPEC §10.1 — order of the steps matters. */
export function normalizeTitle(input: string): string {
  let s = input.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  // 2. drop (feat. x), [remix], (live)...
  s = s.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  // 3. "Song - Remastered 2011" → "Song"
  const dash = s.indexOf(' - ');
  if (dash > 0) s = s.slice(0, dash);
  // 4. drop feat./ft./featuring and everything after
  s = s.replace(/(^|\s)(feat\.?|ft\.|featuring)(\s.*)?$/, ' ');
  // 5. & → y, strip punctuation, collapse spaces
  s = s
    .replace(/&/g, ' y ')
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // 6. leading article (only when something follows it)
  const words = s.split(' ');
  if (words.length > 1 && LEADING_ARTICLES.has(words[0] ?? '')) s = words.slice(1).join(' ');
  return s;
}
