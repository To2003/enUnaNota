import { describe, expect, it } from 'vitest';
import { Sim } from './test-utils';

/**
 * M1 acceptance: 3 players, 5 rounds, every path — typed, doubtful → vote, hum approved and
 * rejected, nobody, level extension and pause.
 */
describe('full match: 3 players × 5 rounds', () => {
  it('plays every path and ends with the right ranking', () => {
    const sim = new Sim({ settings: { songCount: 5 }, keepOrder: true });

    const nextRound = (round: number) => {
      sim.until('ROUND_INTRO');
      expect(sim.pub.round).toBe(round);
      sim.dispatch({ type: 'AUDIO_LOADED', round });
      sim.until('SNIPPET_PLAYING');
      sim.advance(sim.state.config.playLeadMs + 200);
    };

    // R1 — Despacito: typed and correct at level 1
    sim.startAndListen();
    expect(sim.pub.round).toBe(1);
    sim.win('p1');
    sim.type('p1', 'despacito');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p1', method: 'typed', pointsAwarded: 3 });
    expect(sim.pub.reveal?.track.title).toBe('Despacito');
    sim.until('SCOREBOARD');

    // R2 — Tusa: nobody buzzes level 1, extension, p2 hums and the group approves
    nextRound(2);
    sim.until('BUZZ_WAIT');
    sim.until('SNIPPET_PLAYING');
    expect(sim.state.round?.level).toBe(1);
    sim.advance(800);
    sim.win('p2');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p2' });
    sim.vote('p1', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.pub.vote).toMatchObject({ kind: 'hum_confirm', answer: { title: 'Tusa' } });
    sim.vote('p1', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p2', method: 'hum', pointsAwarded: 2 });

    // R3 — La Bachata: p3 hums, rejected; pause mid snippet; nobody gets it
    nextRound(3);
    sim.win('p3');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p3' });
    sim.vote('p1', 'no');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.state.round?.locks.p3).toBe('wrong');
    sim.dispatch({ type: 'PAUSE' });
    sim.advance(30_000);
    expect(sim.state.phase).toBe('PAUSED');
    sim.dispatch({ type: 'RESUME' });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    sim.until('REVEAL');
    expect(sim.pub.reveal).toMatchObject({ winnerId: null, method: 'none', pointsAwarded: 0 });
    expect(sim.state.round?.level).toBe(3);

    // R4 — Persiana Americana: doubtful answer approved by vote
    nextRound(4);
    sim.win('p1');
    sim.type('p1', 'persiana');
    expect(sim.state.phase).toBe('VOTING');
    expect(sim.pub.vote).toMatchObject({
      kind: 'doubtful',
      answer: { title: 'Persiana Americana' },
    });
    sim.vote('p2', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.pub.reveal).toMatchObject({
      winnerId: 'p1',
      method: 'typed_vote',
      pointsAwarded: 3,
    });

    // R5 — Ojitos Lindos: p2 misses, p3 gets it
    nextRound(5);
    sim.win('p2');
    sim.type('p2', 'tití me preguntó');
    expect(sim.state.round?.locks.p2).toBe('wrong');
    sim.advance(600);
    sim.win('p3');
    sim.type('p3', 'ojitos lindos bad bunny');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p3', method: 'typed', pointsAwarded: 3 });

    sim.until('GAME_OVER');
    expect(sim.pub.standings?.map((s) => [s.playerId, s.score, s.position])).toEqual([
      ['p1', 6, 1],
      ['p3', 3, 2],
      ['p2', 2, 3],
    ]);
    const methods = sim.emitted('round:reveal').map((r) => r.method);
    expect(methods).toEqual(['typed', 'hum', 'none', 'typed_vote', 'typed']);
    const p1 = sim.state.players.find((p) => p.id === 'p1')!;
    expect(p1.stats).toMatchObject({ correctTyped: 2, correctHum: 0, wrong: 0 });
    expect(sim.state.players.find((p) => p.id === 'p3')!.stats).toMatchObject({
      correctTyped: 1,
      wrong: 1,
    });
  });
});
