/**
 * M2 acceptance against the REAL services: resolves Spotify track links through the resolver
 * and prints how many end in an auto-accepted Deezer track with preview.
 * Usage: pnpm -F server exec tsx scripts/check-spotify-links.ts <spotifyTrackId|url> ...
 */
import { createMusic } from '../src/music';

const ids = process.argv.slice(2).map((a) => a.replace(/^.*\/track\//, '').replace(/\?.*$/, ''));
const music = createMusic({ musicFixtures: false });
const text = ids.map((id) => `https://open.spotify.com/track/${id}`).join('\n');
const items = await music.resolver.resolve(text);
let ok = 0;
for (const item of items) {
  if (item.status === 'ok') ok++;
  const t = item.track ?? item.candidates?.[0];
  console.log(
    item.status.padEnd(10),
    item.source.padEnd(8),
    item.input.replace('https://open.spotify.com/track/', '').padEnd(24),
    t ? `${t.title} — ${t.artist}` : (item.reason ?? ''),
  );
}
console.log(`\n${ok}/${items.length} auto-resolved (${Math.round((ok / items.length) * 100)}%)`);
