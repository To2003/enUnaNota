/** Jaro-Winkler similarity in [0, 1] (prefix scale 0.1, max prefix 4). */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatched = new Array<boolean>(a.length).fill(false);
  const bMatched = new Array<boolean>(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const from = Math.max(0, i - window);
    const to = Math.min(b.length - 1, i + window);
    for (let j = from; j <= to; j++) {
      if (bMatched[j] || a[i] !== b[j]) continue;
      aMatched[i] = true;
      bMatched[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatched[i]) continue;
    while (!bMatched[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  const m = matches;
  const jaro = (m / a.length + m / b.length + (m - transpositions / 2) / m) / 3;
  let prefix = 0;
  while (prefix < 4 && prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

function lcsLength(a: string, b: string): number {
  if (!a.length || !b.length) return 0;
  let prev = new Array<number>(b.length + 1).fill(0);
  let curr = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      curr[j] =
        a[i - 1] === b[j - 1] ? (prev[j - 1] ?? 0) + 1 : Math.max(prev[j] ?? 0, curr[j - 1] ?? 0);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length] ?? 0;
}

/** Indel-normalized similarity (like rapidfuzz `ratio`): 2·LCS / (|a| + |b|). */
export function ratio(a: string, b: string): number {
  if (!a.length && !b.length) return 1;
  return (2 * lcsLength(a, b)) / (a.length + b.length);
}

/** rapidfuzz-style token_set_ratio in [0, 1]. */
export function tokenSetRatio(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter(Boolean));
  const tb = new Set(b.split(' ').filter(Boolean));
  if (!ta.size && !tb.size) return 1;
  if (!ta.size || !tb.size) return 0;
  const inter = [...ta].filter((t) => tb.has(t)).sort();
  const diffA = [...ta].filter((t) => !tb.has(t)).sort();
  const diffB = [...tb].filter((t) => !ta.has(t)).sort();
  const sect = inter.join(' ');
  const ab = diffA.join(' ');
  const ba = diffB.join(' ');
  if (sect && (!ab || !ba)) return 1;
  const join = (x: string, y: string) => (x && y ? `${x} ${y}` : x || y);
  const t1 = join(sect, ab);
  const t2 = join(sect, ba);
  const scores = [ratio(t1, t2)];
  if (sect) scores.push(ratio(sect, t1), ratio(sect, t2));
  return Math.max(...scores);
}

/**
 * Token-aligned Jaro-Winkler (ADR-008): every token of `candidate` is matched with its most
 * similar token of `answer`, averaged by token length. Plain Jaro-Winkler over whole multi-word
 * strings over-rewards a shared first word ("corazon partido" vs "corazon espinado").
 */
const TOKEN_MATCH_FLOOR = 0.7;

export function tokenJaroWinkler(answer: string, candidate: string): number {
  const ta = answer.split(' ').filter(Boolean);
  const tc = candidate.split(' ').filter(Boolean);
  if (!ta.length || !tc.length) return ta.length === tc.length ? 1 : 0;
  if (ta.length === 1 && tc.length === 1) return jaroWinkler(ta[0] ?? '', tc[0] ?? '');
  let total = 0;
  let weight = 0;
  for (const c of tc) {
    let best = 0;
    for (const a of ta) best = Math.max(best, jaroWinkler(a, c));
    // Unrelated words still score ~0.5 in Jaro-Winkler: treat them as no match.
    total += (best >= TOKEN_MATCH_FLOOR ? best : 0) * c.length;
    weight += c.length;
  }
  return total / weight;
}
