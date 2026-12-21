import { describe, expect, it } from 'vitest';
import {
  classifyAnswer,
  jaroWinkler,
  tokenJaroWinkler,
  normalizeTitle,
  scoreAnswer,
  tokenSetRatio,
  MATCH_THRESHOLDS,
} from './index';

describe('normalizeTitle (SPEC §10.1)', () => {
  it.each([
    ['Despacito', 'despacito'],
    ['Me Rehúso', 'me rehuso'],
    ['Corazón Espinado (feat. Maná)', 'corazon espinado'],
    ['Tusa [Remix]', 'tusa'],
    ['Persiana Americana - Remasterizado 2007', 'persiana americana'],
    ['Ella No Es Tuya ft. Nicki Nicole', 'ella no es tuya'],
    ['Taki Taki featuring Selena Gomez', 'taki taki'],
    ['Rock & Roll', 'rock y roll'],
    ['¡¿Qué hago yo?!', 'que hago yo'],
    ['La Bachata', 'bachata'],
    ['The Final Countdown', 'final countdown'],
    ['Los Dinosaurios', 'dinosaurios'],
    ['  Muchos    espacios  ', 'muchos espacios'],
    ['A Thousand Years', 'thousand years'],
    ['Ñandú', 'nandu'],
    ['Pa\u0301jaros', 'pajaros'],
    ['El', 'el'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });
});

describe('similarity primitives', () => {
  it('tokenJaroWinkler aligns tokens instead of rewarding a shared first word', () => {
    expect(tokenJaroWinkler('corazon partido', 'corazon espinado')).toBeLessThan(0.85);
    expect(tokenJaroWinkler('me reuso', 'me rehuso')).toBeGreaterThan(0.9);
    expect(tokenJaroWinkler('', '')).toBe(1);
    expect(tokenJaroWinkler('', 'a')).toBe(0);
  });
  it('jaroWinkler is 1 for equal strings and 0 for empty', () => {
    expect(jaroWinkler('despacito', 'despacito')).toBe(1);
    expect(jaroWinkler('', 'abc')).toBe(0);
    expect(jaroWinkler('', '')).toBe(1);
  });
  it('jaroWinkler rewards common prefixes', () => {
    expect(jaroWinkler('martha', 'marhta')).toBeCloseTo(0.961, 2);
    expect(jaroWinkler('dixon', 'dicksonx')).toBeCloseTo(0.813, 2);
  });
  it('tokenSetRatio ignores order and duplicates', () => {
    expect(tokenSetRatio('sol rayando', 'rayando sol')).toBe(1);
    expect(tokenSetRatio('abc', 'xyz')).toBeLessThan(0.4);
    expect(tokenSetRatio('', '')).toBe(1);
    expect(tokenSetRatio('', 'a')).toBe(0);
  });
});

type Expected = 'correct' | 'doubtful' | 'wrong';
interface Case {
  answer: string;
  title: string;
  artist?: string;
  aliases?: string[];
  expected: Expected;
}

// SPEC §10.2: table with ≥ 40 real-world Spanish cases.
const cases: Case[] = [
  // --- correct -------------------------------------------------------------
  { answer: 'despacito', title: 'Despacito', artist: 'Luis Fonsi', expected: 'correct' },
  { answer: 'Despasito', title: 'Despacito', artist: 'Luis Fonsi', expected: 'correct' },
  { answer: 'despacito luis fonsi', title: 'Despacito', artist: 'Luis Fonsi', expected: 'correct' },
  { answer: 'despasito fonsi', title: 'Despacito', artist: 'Luis Fonsi', expected: 'correct' },
  { answer: 'tusa', title: 'Tusa', artist: 'KAROL G, Nicki Minaj', expected: 'correct' },
  { answer: 'tusa remix', title: 'Tusa', artist: 'KAROL G', expected: 'correct' },
  { answer: 'TUSA', title: 'Tusa (Remix)', artist: 'KAROL G', expected: 'correct' },
  { answer: 'bachata', title: 'La Bachata', artist: 'Manuel Turizo', expected: 'correct' },
  { answer: 'la bachata', title: 'La Bachata', artist: 'Manuel Turizo', expected: 'correct' },
  { answer: 'me rehuso', title: 'Me Rehúso', artist: 'Danny Ocean', expected: 'correct' },
  { answer: 'me reuso', title: 'Me Rehúso', artist: 'Danny Ocean', expected: 'correct' },
  {
    answer: 'corazon espinado',
    title: 'Corazón Espinado (feat. Maná)',
    artist: 'Santana',
    expected: 'correct',
  },
  {
    answer: 'Corazón espinado',
    title: 'Corazón Espinado (feat. Maná)',
    artist: 'Santana',
    expected: 'correct',
  },
  {
    answer: 'persiana americana',
    title: 'Persiana Americana - Remasterizado 2007',
    artist: 'Soda Stereo',
    expected: 'correct',
  },
  {
    answer: 'de musica ligera',
    title: 'De Música Ligera',
    artist: 'Soda Stereo',
    expected: 'correct',
  },
  {
    answer: 'musica ligera',
    title: 'De Música Ligera',
    artist: 'Soda Stereo',
    expected: 'correct',
  },
  { answer: 'la flaca', title: 'La Flaca', artist: 'Jarabe De Palo', expected: 'correct' },
  { answer: 'flaca', title: 'La Flaca', artist: 'Jarabe De Palo', expected: 'correct' },
  { answer: 'mi gente', title: 'Mi Gente', artist: 'J Balvin, Willy William', expected: 'correct' },
  { answer: 'mi jente', title: 'Mi Gente', artist: 'J Balvin', expected: 'correct' },
  { answer: 'gasolina', title: 'Gasolina', artist: 'Daddy Yankee', expected: 'correct' },
  { answer: 'gasolna', title: 'Gasolina', artist: 'Daddy Yankee', expected: 'correct' },
  {
    answer: 'ojitos lindos',
    title: 'Ojitos Lindos',
    artist: 'Bad Bunny, Bomba Estéreo',
    expected: 'correct',
  },
  {
    answer: 'la bicicleta',
    title: 'La Bicicleta',
    artist: 'Carlos Vives, Shakira',
    expected: 'correct',
  },
  {
    answer: 'bicicleta shakira',
    title: 'La Bicicleta',
    artist: 'Carlos Vives, Shakira',
    expected: 'correct',
  },
  { answer: 'tren al sur', title: 'Tren al Sur', artist: 'Los Prisioneros', expected: 'correct' },
  { answer: 'rayando el sol', title: 'Rayando el Sol', artist: 'Maná', expected: 'correct' },
  { answer: 'rayando el sol mana', title: 'Rayando el Sol', artist: 'Maná', expected: 'correct' },
  {
    answer: 'ella no es tuya',
    title: 'Ella No Es Tuya - Remix',
    artist: 'Rochy RD, Myke Towers, Nicki Nicole',
    expected: 'correct',
  },
  { answer: 'rock y roll', title: 'Rock & Roll', artist: 'Varios', expected: 'correct' },
  {
    answer: 'te vi',
    title: 'Un Vestido y un Amor',
    artist: 'Fito Páez',
    aliases: ['Te vi'],
    expected: 'correct',
  },
  {
    answer: 'final countdown',
    title: 'The Final Countdown',
    artist: 'Europe',
    expected: 'correct',
  },
  { answer: 'tu', title: 'Tú', artist: 'Noelia', expected: 'correct' },
  {
    answer: 'ciudad de la furia',
    title: 'En La Ciudad De La Furia',
    artist: 'Soda Stereo',
    expected: 'correct',
  },
  {
    answer: 'muchachos',
    title: 'Muchachos, Ahora Nos Volvimos a Ilusionar',
    artist: 'La Mosca Tsé-Tsé',
    aliases: ['Muchachos'],
    expected: 'correct',
  },
  {
    answer: 'quevedo',
    title: 'Quevedo: Bzrp Music Sessions, Vol. 52',
    artist: 'Bizarrap, Quevedo',
    aliases: ['Quedate'],
    expected: 'doubtful',
  },
  {
    answer: 'quedate',
    title: 'Quevedo: Bzrp Music Sessions, Vol. 52',
    artist: 'Bizarrap, Quevedo',
    aliases: ['Quedate'],
    expected: 'correct',
  },
  { answer: 'pepas', title: 'Pepas', artist: 'Farruko', expected: 'correct' },
  { answer: 'pepaz', title: 'Pepas', artist: 'Farruko', expected: 'correct' },
  // --- doubtful → group vote -------------------------------------------------
  { answer: 'ella', title: 'Ella No Es Tuya', artist: 'Rochy RD', expected: 'doubtful' },
  { answer: 'gente', title: 'Mi Gente', artist: 'J Balvin', expected: 'doubtful' },
  { answer: 'bohemian', title: 'Bohemian Rhapsody', artist: 'Queen', expected: 'doubtful' },
  { answer: 'persiana', title: 'Persiana Americana', artist: 'Soda Stereo', expected: 'doubtful' },
  {
    answer: 'musica liviana',
    title: 'De Música Ligera',
    artist: 'Soda Stereo',
    expected: 'doubtful',
  },
  { answer: 'rayandoel sol', title: 'Rayando el Sol', artist: 'Maná', expected: 'doubtful' },
  { answer: 'corazon partido', title: 'Corazón Espinado', artist: 'Santana', expected: 'doubtful' },
  { answer: 'me gustas', title: 'Me Rehúso', artist: 'Danny Ocean', expected: 'wrong' },
  // --- wrong ---------------------------------------------------------------
  { answer: 'gasolina', title: 'Despacito', artist: 'Luis Fonsi', expected: 'wrong' },
  { answer: 'la', title: 'La Bachata', artist: 'Manuel Turizo', expected: 'wrong' },
  { answer: 'tu', title: 'Tusa', artist: 'KAROL G', expected: 'wrong' },
  { answer: 'hola', title: 'Despacito', artist: 'Luis Fonsi', expected: 'wrong' },
  { answer: 'luis fonsi', title: 'Despacito', artist: 'Luis Fonsi', expected: 'wrong' },
  { answer: 'soda stereo', title: 'De Música Ligera', artist: 'Soda Stereo', expected: 'wrong' },
  { answer: 'bicicleta', title: 'La Gozadera', artist: 'Gente de Zona', expected: 'wrong' },
  { answer: 'amor', title: 'Tusa', artist: 'KAROL G', expected: 'wrong' },
  { answer: 'rayando', title: 'Tren al Sur', artist: 'Los Prisioneros', expected: 'wrong' },
  { answer: 'cumbia', title: 'Ojitos Lindos', artist: 'Bad Bunny', expected: 'wrong' },
  { answer: '???', title: 'Despacito', artist: 'Luis Fonsi', expected: 'wrong' },
];

describe('classifyAnswer table (SPEC §10.2)', () => {
  it('has at least 40 cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(40);
  });

  it.each(cases)(
    '"$answer" vs "$title" → $expected',
    ({ answer, title, artist, aliases, expected }) => {
      const target = { title, artist, aliases };
      const result = classifyAnswer(answer, target);
      expect({ verdict: result.verdict, score: result.score }).toMatchObject({ verdict: expected });
    },
  );
});

describe('scoreAnswer', () => {
  it('answers of ≤ 3 characters are always below the doubtful threshold unless exact', () => {
    expect(scoreAnswer('des', { title: 'Despacito' })).toBeLessThan(MATCH_THRESHOLDS.doubtful);
    expect(scoreAnswer('yo', { title: 'Yo' })).toBe(1);
  });
  it('is between 0 and 1', () => {
    const s = scoreAnswer('cualquier cosa', { title: 'Otra cosa distinta' });
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(1);
  });
  it('uses the best alias', () => {
    expect(scoreAnswer('te vi', { title: 'Un Vestido y un Amor', aliases: ['Te vi'] })).toBe(1);
  });
});
