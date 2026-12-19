import { ROOM_CODE_ALPHABET } from '@lasaco/shared';
import { randomBytes, randomInt } from 'node:crypto';

// Basic rioplatense blocklist (SPEC §15). Matching is on normalized words.
const BLOCKED = [
  'puto',
  'puta',
  'pelotudo',
  'pelotuda',
  'forro',
  'forra',
  'boludo',
  'concha',
  'pija',
  'verga',
  'trolo',
  'mogolico',
  'nazi',
  'hitler',
  'culiado',
  'conchudo',
];

export function isNameAllowed(name: string): boolean {
  const norm = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ');
  const squashed = norm.replace(/\s+/g, '');
  return !BLOCKED.some((w) => norm.split(' ').includes(w) || squashed.includes(w));
}

export function randomRoomCode(): string {
  return Array.from(
    { length: 6 },
    () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
  ).join('');
}

export const randomToken = () => randomBytes(18).toString('base64url');
export const randomId = () => randomBytes(6).toString('base64url');
