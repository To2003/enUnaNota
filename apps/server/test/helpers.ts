import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { FetchLike } from '../src/music/types';

export function fixture(path: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${path}`, import.meta.url)), 'utf8');
}

type Route = [RegExp, () => Response | Promise<Response>];

/** fetch replacement driven by a list of [urlRegex, response] — no network in tests. */
export function fakeFetch(routes: Route[]): FetchLike & { calls: string[] } {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(url);
    const decoded = decodeURIComponent(url);
    for (const [re, res] of routes) if (re.test(decoded)) return res();
    return new Response('not found', { status: 404 });
  }) as FetchLike & { calls: string[] };
  fn.calls = calls;
  return fn;
}

export const json = (file: string) => () =>
  new Response(fixture(file), { status: 200, headers: { 'content-type': 'application/json' } });
export const html = (file: string) => () =>
  new Response(fixture(file), { status: 200, headers: { 'content-type': 'text/html' } });
