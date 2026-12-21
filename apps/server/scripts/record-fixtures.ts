/**
 * Records REAL Deezer / Spotify responses into test/fixtures/live (run once on a machine with
 * network, then commit). Usage: pnpm -F server fixtures:record [spotifyTrackId ...]
 * `--embeds` records only the Spotify embed pages of playlists / albums (ADR-013).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../test/fixtures/live/', import.meta.url));
mkdirSync(out, { recursive: true });

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const embedsOnly = process.argv.includes('--embeds');
const spotifyIds = args.length ? args : ['6habFhsOp2NvshLv26DqMb'];
const embeds = [
  ['playlist', '3z0zQdiFbPdiZ1I7xRpqPx'], // "Old School Reggaeton", 93 tracks (beta test)
  ['album', '3RQQmkQEvNCY4prGKE6oc5'], // "Un Verano Sin Ti", 23 tracks
] as const;
const UA = 'Mozilla/5.0 (compatible; LaSacoBot/1.0; +link preview)';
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

// Embed pages: keep only the __NEXT_DATA__ script (the rest is markup and scripts).
for (const [type, id] of embeds) {
  const res = await fetch(`https://open.spotify.com/embed/${type}/${id}`, {
    headers: { 'user-agent': UA, 'accept-language': 'en' },
  });
  const page = await res.text();
  const data = /<script id="__NEXT_DATA__"[\s\S]*?<\/script>/.exec(page)?.[0] ?? '';
  writeFileSync(`${out}spotify-embed-${type}-${id}.html`, `<html><body>${data}</body></html>\n`);
  console.log(res.status, `spotify-embed-${type}-${id}.html`, data.length, 'bytes');
}
if (embedsOnly) process.exit(0);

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
  await save(`spotify-page-${id}.html`, url, { 'user-agent': UA, 'accept-language': 'en' });
}
