/**
 * Records REAL Deezer / Spotify responses into test/fixtures/live (run once on a machine with
 * network, then commit). Usage: pnpm -F server fixtures:record [spotifyTrackId ...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../test/fixtures/live/', import.meta.url));
mkdirSync(out, { recursive: true });

const spotifyIds = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['6habFhsOp2NvshLv26DqMb'];
const searches = [
  'track:"Despacito" artist:"Luis Fonsi"',
  'Persiana Americana Soda Stereo',
  'tusa karol g',
  // Strict search returns unrelated mixtape tracks for these; the plain one finds the song.
  'track:"The Man" artist:"The Killers"',
  'The Man The Killers',
];

async function save(name: string, url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers });
  const body = await res.text();
  writeFileSync(`${out}${name}`, body);
  console.log(res.status, name, body.length, 'bytes');
}

for (const [i, q] of searches.entries()) {
  await save(
    `deezer-search-${i}.json`,
    `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`,
  );
}
for (const id of spotifyIds) {
  const url = `https://open.spotify.com/track/${id}`;
  await save(
    `spotify-oembed-${id}.json`,
    `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
  );
  await save(`spotify-page-${id}.html`, url, {
    'user-agent': 'Mozilla/5.0 (compatible; LaSacoBot/1.0; +link preview)',
    'accept-language': 'en',
  });
}
