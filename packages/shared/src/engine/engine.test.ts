import { describe, expect, it } from 'vitest';
import { Sim, TRACKS } from './test-utils';
import { createEngine, reduce, toPublicState, DEFAULT_ENGINE_CONFIG } from './index';
import { parseSettings, DEFAULT_SETTINGS, matchSettingsSchema } from '../types/settings';
import type { Effect, EngineTrack } from './types';

const titles = TRACKS.map((t) => t.title);
function leaksTitle(value: unknown, title: string) {
  return JSON.stringify(value).toLowerCase().includes(title.toLowerCase());
}

describe('settings (SPEC §3.2)', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      mode: 'screen',
      songCount: 10,
      snippetLevelsMs: [1000, 2000, 4000, 8000],
      pointsByLevel: [3, 2, 1, 1],
      ownSongsLocked: true,
      answerTimeMs: 15000,
      voteTimeMs: 12000,
    });
  });
  it('rejects inconsistent settings', () => {
    expect(matchSettingsSchema.safeParse({ pointsByLevel: [1] }).success).toBe(false);
    expect(matchSettingsSchema.safeParse({ allowTyping: false, allowHumming: false }).success).toBe(
      false,
    );
    expect(matchSettingsSchema.safeParse({ songCount: 2 }).success).toBe(false);
  });
});

describe('lobby', () => {
  it('joins players up to 12', () => {
    const sim = new Sim({ players: 12 });
    expect(sim.state.players).toHaveLength(12);
    const fx = sim.join('p13');
    expect(fx).toContainEqual({ type: 'error', code: 'ROOM_FULL', playerId: 'p13' });
    expect(sim.state.players).toHaveLength(12);
  });

  it('re-joining with the same id updates the player instead of duplicating', () => {
    const sim = new Sim({ players: 2 });
    sim.join('p1', 'Juli');
    expect(sim.state.players).toHaveLength(2);
    expect(sim.state.players[0]?.name).toBe('Juli');
  });

  it('needs one connected player and at least one track to start (ADR-011)', () => {
    const none = new Sim({ players: 0 });
    expect(none.dispatch({ type: 'START' })).toContainEqual({
      type: 'error',
      code: 'NOT_ENOUGH_PLAYERS',
    });
    expect(none.state.phase).toBe('LOBBY');

    const noTracks = new Sim({ players: 2, tracks: [] });
    expect(noTracks.dispatch({ type: 'START' })).toContainEqual({
      type: 'error',
      code: 'NO_TRACKS',
    });

    const disconnected = new Sim({ players: 1 });
    disconnected.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    expect(disconnected.dispatch({ type: 'START' })).toContainEqual({
      type: 'error',
      code: 'NOT_ENOUGH_PLAYERS',
    });

    const solo = new Sim({ players: 1 });
    solo.dispatch({ type: 'START' });
    expect(solo.state.phase).toBe('ROUND_INTRO');
  });

  it('removes players and adds tracks only in the lobby', () => {
    const sim = new Sim({ players: 3, tracks: [] });
    sim.dispatch({ type: 'PLAYER_REMOVE', playerId: 'p3' });
    expect(sim.state.players.map((p) => p.id)).toEqual(['p1', 'p2']);
    sim.dispatch({ type: 'ADD_TRACKS', tracks: [TRACKS[0]!, TRACKS[0]!, TRACKS[1]!] });
    expect(sim.state.pool).toHaveLength(2);
    sim.dispatch({ type: 'START' });
    expect(sim.dispatch({ type: 'ADD_TRACKS', tracks: [TRACKS[2]!] })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
  });

  it('rejects new players once the game started', () => {
    const sim = new Sim({ players: 2 });
    sim.dispatch({ type: 'START' });
    expect(sim.join('late')).toContainEqual({
      type: 'error',
      code: 'GAME_IN_PROGRESS',
      playerId: 'late',
    });
  });

  it('updates settings only in the lobby', () => {
    const sim = new Sim({ players: 2 });
    sim.dispatch({ type: 'UPDATE_SETTINGS', settings: parseSettings({ songCount: 5 }) });
    expect(sim.state.settings.songCount).toBe(5);
    sim.dispatch({ type: 'START' });
    expect(sim.dispatch({ type: 'UPDATE_SETTINGS', settings: DEFAULT_SETTINGS })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
  });
});

describe('round intro and snippets', () => {
  it('picks min(songCount, pool) tracks without repetition, least played first', () => {
    const tracks = TRACKS.map((t, i) => ({ ...t, timesPlayed: i < 3 ? 5 : 0 }));
    const sim = new Sim({ settings: { songCount: 3 }, tracks });
    sim.dispatch({ type: 'START' });
    expect(sim.state.queue.map((t) => t.id).sort()).toEqual(['t4', 't5', 't6']);
    const big = new Sim({ settings: { songCount: 50 } });
    big.dispatch({ type: 'START' });
    expect(big.state.queue).toHaveLength(TRACKS.length);
    expect(new Set(big.state.queue.map((t) => t.id)).size).toBe(TRACKS.length);
  });

  it('asks the server to prepare audio and waits for it (max introMaxMs)', () => {
    const sim = new Sim();
    const fx = sim.dispatch({ type: 'START' });
    expect(sim.state.phase).toBe('ROUND_INTRO');
    expect(fx).toContainEqual({ type: 'prepare_audio', round: 1, trackId: sim.currentTrack.id });
    sim.advance(DEFAULT_ENGINE_CONFIG.introMs);
    expect(sim.state.phase).toBe('ROUND_INTRO');
    sim.advance(DEFAULT_ENGINE_CONFIG.introMaxMs - DEFAULT_ENGINE_CONFIG.introMs);
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('starts right after the intro when audio was already loaded', () => {
    const sim = new Sim();
    sim.dispatch({ type: 'START' });
    sim.dispatch({ type: 'AUDIO_LOADED', round: 99 }); // stale round: ignored
    expect(sim.state.round?.audioReady).toBe(false);
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    sim.advance(DEFAULT_ENGINE_CONFIG.introMs);
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('starts as soon as audio loads after the intro elapsed', () => {
    const sim = new Sim();
    sim.dispatch({ type: 'START' });
    sim.advance(DEFAULT_ENGINE_CONFIG.introMs + 200);
    expect(sim.state.phase).toBe('ROUND_INTRO');
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('plays level 1 with a lead time and opens the buzzer', () => {
    const sim = new Sim();
    sim.dispatch({ type: 'START' });
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    sim.advance(DEFAULT_ENGINE_CONFIG.introMs);
    const play = sim.effects.find((e) => e.type === 'play');
    expect(play).toMatchObject({
      type: 'play',
      round: 1,
      level: 0,
      durationMs: 1000,
      startAt: sim.now + 400,
      offsetMs: 0,
    });
    expect(sim.emitted('buzz:open')).toHaveLength(1);
    expect(sim.pub.snippet).toEqual({ level: 0, startAt: sim.now + 400, durationMs: 1000 });
  });

  it('extends through every level and gives up without points (CU-20)', () => {
    const sim = new Sim();
    sim.startAndListen();
    const levels: number[] = [];
    for (let level = 0; level < 4; level++) {
      expect(sim.state.phase).toBe('SNIPPET_PLAYING');
      levels.push(sim.state.round!.level);
      sim.until('BUZZ_WAIT');
      if (level < 3) {
        expect(sim.pub.deadlineAt).toBe(sim.now + 5000);
        sim.until('SNIPPET_PLAYING');
      }
    }
    expect(levels).toEqual([0, 1, 2, 3]);
    expect(sim.pub.deadlineAt).toBe(sim.now + 8000);
    sim.advance(8000);
    expect(sim.state.phase).toBe('REVEAL');
    expect(sim.pub.reveal).toMatchObject({ winnerId: null, method: 'none', pointsAwarded: 0 });
    const durations = sim.effects
      .filter((e) => e.type === 'play' && e.level !== null)
      .map((e) => (e as { durationMs: number }).durationMs);
    expect(durations).toEqual([1000, 2000, 4000, 8000]);
  });

  it('non-progressive snippets repeat level 1 and score pointsByLevel[0]', () => {
    const sim = new Sim({ settings: { progressiveSnippets: false } });
    sim.startAndListen();
    sim.until('BUZZ_WAIT');
    sim.until('SNIPPET_PLAYING');
    expect(sim.pub.snippet?.durationMs).toBe(1000);
    sim.advance(500);
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    expect(sim.pub.reveal?.pointsAwarded).toBe(3);
  });
});

describe('buzzer (SPEC §9)', () => {
  it('locks a player that presses 3 times before the snippet starts', () => {
    const sim = new Sim();
    sim.dispatch({ type: 'START' });
    sim.buzz('p1');
    sim.buzz('p1');
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBeNull();
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    sim.until('SNIPPET_PLAYING');
    sim.buzz('p1'); // still before startAt (lead time) → early
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('spam');
    sim.advance(500);
    sim.buzz('p1');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('first valid buzz stops the audio and opens a 150 ms window', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.clearEffects();
    sim.buzz('p2');
    expect(sim.state.phase).toBe('BUZZ_RESOLVING');
    expect(sim.effects).toContainEqual({ type: 'stop', at: sim.now });
    expect(sim.effects).toContainEqual(
      expect.objectContaining({ type: 'cancel', id: 'snippet_end' }),
    );
    sim.advance(150);
    expect(sim.state.phase).toBe('ANSWERING');
    expect(sim.pub.buzzWinnerId).toBe('p2');
    expect(sim.emitted('buzz:won')[0]).toMatchObject({ playerId: 'p2' });
  });

  it('the lowest compensated time inside the window wins, latency capped at 150 ms', () => {
    const sim = new Sim({ players: 4 });
    sim.startAndListen();
    const t0 = sim.now;
    sim.buzz('p1', 20); // compensated t0-20
    sim.advance(60);
    sim.buzz('p2', 120); // compensated t0+60-120 = t0-60 → best
    sim.advance(60);
    sim.buzz('p3', 400); // capped at 150: t0+120-150 = t0-30
    sim.buzz('p2', 120); // duplicate ignored
    sim.advance(40); // window closes at t0+150
    expect(sim.state.phase).toBe('ANSWERING');
    expect(sim.pub.buzzWinnerId).toBe('p2');
    expect(sim.state.round!.reactionMs).toBe(t0 - 60 - sim.state.round!.snippetStartAt!);
    sim.buzz('p4'); // after window → ignored
    expect(sim.pub.buzzWinnerId).toBe('p2');
  });

  it('exact compensated tie → earliest arrival wins', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.buzz('p1', 0);
    sim.advance(50);
    sim.buzz('p2', 50);
    sim.advance(100);
    expect(sim.pub.buzzWinnerId).toBe('p1');
  });

  it('ignores buzzes from locked, unknown or disconnected players and in other phases', () => {
    const sim = new Sim();
    sim.buzz('p1'); // lobby
    expect(sim.state.phase).toBe('LOBBY');
    sim.startAndListen();
    sim.buzz('ghost');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p3', connected: false });
    sim.buzz('p3');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });
});

describe('typed answers (CU-17)', () => {
  it('correct answer scores pointsByLevel and reveals', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title.toLowerCase());
    expect(sim.state.phase).toBe('REVEAL');
    expect(sim.score('p1')).toBe(3);
    expect(sim.emitted('answer:typed_result')[0]).toMatchObject({
      playerId: 'p1',
      verdict: 'correct',
    });
    const reveal = sim.emitted('round:reveal')[0]!;
    expect(reveal).toMatchObject({
      round: 1,
      winnerId: 'p1',
      method: 'typed',
      pointsAwarded: 3,
      scores: { p1: 3 },
    });
    expect(reveal.track.title).toBe(sim.currentTrack.title);
    expect(sim.effects).toContainEqual(
      expect.objectContaining({ type: 'play', level: null, offsetMs: 0, durationMs: 15000 }),
    );
  });

  it('scores less on later levels', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.until('BUZZ_WAIT');
    sim.until('SNIPPET_PLAYING');
    sim.until('BUZZ_WAIT');
    sim.until('SNIPPET_PLAYING'); // level 3 (index 2)
    sim.advance(1000);
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    expect(sim.score('p1')).toBe(1);
  });

  it('speed bonus adds 1 point for reactions under 1.5 s', () => {
    const fast = new Sim({ settings: { speedBonus: true } });
    fast.startAndListen();
    fast.win('p1');
    fast.type('p1', fast.currentTrack.title);
    expect(fast.score('p1')).toBe(4);

    const slow = new Sim({ settings: { speedBonus: true } });
    slow.startAndListen();
    slow.advance(1500);
    slow.win('p1');
    slow.type('p1', slow.currentTrack.title);
    expect(slow.score('p1')).toBe(3);
  });

  it('wrong answer locks the player, replays the same level and reopens the buzzer', () => {
    const sim = new Sim({ settings: { wrongPenalty: 1 } });
    sim.startAndListen();
    sim.win('p1');
    sim.clearEffects();
    sim.type('p1', 'cualquier verdura');
    expect(sim.emitted('answer:typed_result')[0]).toMatchObject({
      verdict: 'wrong',
      text: 'cualquier verdura',
    });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('wrong');
    expect(sim.score('p1')).toBe(0); // penalty never goes below 0
    expect(sim.effects).toContainEqual(expect.objectContaining({ type: 'play', level: 0 }));
    expect(sim.emitted('buzz:open')[0]?.lockedPlayerIds).toEqual(['p1']);
    sim.advance(500);
    sim.buzz('p1');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    sim.win('p2');
    expect(sim.pub.buzzWinnerId).toBe('p2');
  });

  it('penalty subtracts from a positive score', () => {
    const sim = new Sim({ settings: { wrongPenalty: 2 } });
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'AUDIO_LOADED', round: 2 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(500);
    sim.win('p1');
    sim.type('p1', 'nada que ver');
    expect(sim.score('p1')).toBe(1);
  });

  it('answer timeout counts as wrong', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    expect(sim.pub.deadlineAt).toBe(sim.now + 15000);
    sim.advance(15000);
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('wrong');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('only the buzz winner can answer, and only if typing is allowed', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    expect(sim.type('p2', 'x')).toContainEqual({
      type: 'error',
      code: 'NOT_YOUR_TURN',
      playerId: 'p2',
    });
    const hum = new Sim({ settings: { allowTyping: false } });
    hum.startAndListen();
    hum.win('p1');
    expect(hum.type('p1', 'x')).toContainEqual({
      type: 'error',
      code: 'TYPING_DISABLED',
      playerId: 'p1',
    });
    const typ = new Sim({ settings: { allowHumming: false } });
    typ.startAndListen();
    typ.win('p1');
    expect(typ.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' })).toContainEqual({
      type: 'error',
      code: 'HUMMING_DISABLED',
      playerId: 'p1',
    });
    expect(typ.dispatch({ type: 'ANSWER_HUM', playerId: 'p2' })).toContainEqual({
      type: 'error',
      code: 'NOT_YOUR_TURN',
      playerId: 'p2',
    });
  });

  it('all players locked → reveal without winner', () => {
    const sim = new Sim({ players: 2 });
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', 'no se');
    sim.advance(500);
    sim.win('p2');
    sim.type('p2', 'ni idea');
    expect(sim.state.phase).toBe('REVEAL');
    expect(sim.pub.reveal).toMatchObject({ winnerId: null, method: 'none' });
  });

  it('the title never leaves the engine before the reveal', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.until('BUZZ_WAIT');
    sim.win('p1');
    sim.type('p1', 'zzzz');
    const title = sim.currentTrack.title;
    const beforeReveal = sim.effects.filter((e) => e.type !== 'game_over');
    expect(beforeReveal.some((e) => leaksTitle(e, title))).toBe(false);
    expect(leaksTitle(sim.pub, title)).toBe(false);
    expect(titles).toContain(title);
  });
});

/** Every eligible voter answers the hum confirmation the same way. */
function confirm(sim: Sim, value: 'yes' | 'no') {
  expect(sim.state.round?.vote?.kind).toBe('hum_confirm');
  for (const id of sim.state.round?.vote?.eligible ?? []) {
    if (sim.state.phase === 'VOTING') sim.vote(id, value);
  }
}

describe('humming and votes (CU-18, CU-19)', () => {
  function humming(players = 3) {
    const sim = new Sim({ players });
    sim.startAndListen();
    sim.win('p1');
    sim.clearEffects();
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    return sim;
  }

  it('opens a vote for everyone but the hummer, without the answer', () => {
    const sim = humming(3);
    expect(sim.state.phase).toBe('VOTING');
    const open = sim.emitted('vote:open')[0]!;
    expect(open).toMatchObject({ kind: 'hum', subjectId: 'p1', eligibleIds: ['p2', 'p3'] });
    expect(open.answer).toBeUndefined();
    expect(leaksTitle(sim.pub, sim.currentTrack.title)).toBe(false);
    expect(sim.pub.deadlineAt).toBe(sim.now + 12000);
  });

  it('approved hum scores like a typed answer (method hum) once the group confirms it', () => {
    const sim = humming(3);
    sim.vote('p2', 'yes');
    expect(sim.state.phase).toBe('VOTING');
    expect(sim.emitted('vote:update').at(-1)).toEqual({ yes: 1, no: 0, unsure: 0, eligible: 2 });
    sim.vote('p3', 'yes');
    expect(sim.emitted('vote:result')[0]).toEqual({
      approved: true,
      yes: 2,
      no: 0,
      unsure: 0,
      kind: 'hum',
      subjectId: 'p1',
      decidedBy: 'group',
    });
    expect(sim.pub.vote?.kind).toBe('hum_confirm');
    expect(sim.score('p1')).toBe(0);
    confirm(sim, 'yes');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p1', method: 'hum', pointsAwarded: 3 });
    expect(sim.state.players.find((p) => p.id === 'p1')?.stats.correctHum).toBe(1);
  });

  it('rejected hum locks the hummer and resumes the snippet', () => {
    const sim = humming(3);
    sim.vote('p2', 'no'); // 1 no ≥ half of 2 → rejected
    expect(sim.emitted('vote:result')[0]).toMatchObject({ approved: false });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('wrong');
  });

  it('1 eligible voter decides alone', () => {
    const yes = humming(2);
    yes.vote('p2', 'yes');
    yes.vote('p2', 'yes'); // confirmation
    expect(yes.pub.reveal?.winnerId).toBe('p1');
    const no = humming(2);
    no.vote('p2', 'no');
    expect(no.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('7 eligible voters: closes at 4 yes (more than half) or 4 no (at least half)', () => {
    const sim = humming(8);
    for (const p of ['p2', 'p3', 'p4']) sim.vote(p, 'yes');
    for (const p of ['p5', 'p6', 'p7']) sim.vote(p, 'no');
    expect(sim.state.phase).toBe('VOTING');
    sim.vote('p8', 'yes');
    expect(sim.emitted('vote:result')[0]).toMatchObject({ approved: true, yes: 4, no: 3 });

    const rejected = humming(8);
    for (const p of ['p2', 'p3', 'p4', 'p5']) rejected.vote(p, 'no');
    expect(rejected.emitted('vote:result')[0]).toMatchObject({ approved: false, no: 4 });
  });

  it('votes can change until closing; timeout with tie or no votes is rejected', () => {
    const tie = humming(5); // 4 eligible
    tie.vote('p2', 'no');
    tie.vote('p2', 'yes'); // changed
    tie.vote('p3', 'no');
    expect(tie.emitted('vote:update').at(-1)).toEqual({ yes: 1, no: 1, unsure: 0, eligible: 4 });
    tie.advance(12000);
    expect(tie.emitted('vote:result')[0]).toMatchObject({ approved: false, yes: 1, no: 1 });

    const nobody = humming(3);
    nobody.advance(12000);
    expect(nobody.emitted('vote:result')[0]).toMatchObject({ approved: false, yes: 0, no: 0 });

    const majority = humming(5);
    majority.vote('p2', 'yes');
    majority.advance(12000);
    expect(majority.emitted('vote:result')[0]).toMatchObject({ approved: true, yes: 1, no: 0 });
  });

  it('the subject and outsiders cannot vote', () => {
    const sim = humming(3);
    expect(sim.vote('p1', 'yes')).toContainEqual({
      type: 'error',
      code: 'NOT_ELIGIBLE',
      playerId: 'p1',
    });
    expect(sim.vote('ghost', 'yes')).toContainEqual({
      type: 'error',
      code: 'NOT_ELIGIBLE',
      playerId: 'ghost',
    });
  });

  it('a voter disconnecting shrinks the electorate; nobody left → approved', () => {
    const sim = humming(4); // eligible p2 p3 p4
    sim.vote('p2', 'yes');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p4', connected: false });
    expect(sim.state.phase).toBe('VOTING');
    sim.vote('p3', 'yes');
    expect(sim.pub.vote?.kind).toBe('hum_confirm');
    expect(sim.pub.vote?.eligibleIds).toEqual(['p2', 'p3']);
    confirm(sim, 'yes');
    expect(sim.pub.reveal?.winnerId).toBe('p1');

    const alone = humming(2);
    alone.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    expect(alone.emitted('vote:result').map((r) => [r.kind, r.approved])).toEqual([
      ['hum', true],
      ['hum_confirm', true],
    ]);
    expect(alone.pub.reveal?.winnerId).toBe('p1');
  });

  it('a voter disconnecting can close the vote by threshold', () => {
    const sim = humming(4); // eligible p2 p3 p4 (need yes > 1.5)
    sim.vote('p2', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.emitted('vote:result')[0]).toMatchObject({ approved: true });
    const sim2 = humming(5); // eligible p2..p5: yes>2 or no>=2
    sim2.vote('p2', 'no');
    sim2.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p5', connected: false });
    sim2.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p4', connected: false }); // eligible 2, no ≥ 1
    expect(sim2.emitted('vote:result')[0]).toMatchObject({ approved: false });
  });
});

describe('doubtful answers', () => {
  function doubtful() {
    const sim = new Sim({ keepOrder: true });
    sim.startAndListen(); // first track: Despacito
    sim.win('p1');
    sim.clearEffects();
    sim.type('p1', 'despa'); // short → capped → doubtful
    return sim;
  }

  it('opens a vote showing what was typed and the real answer', () => {
    const sim = doubtful();
    expect(sim.emitted('answer:typed_result')[0]).toMatchObject({
      verdict: 'doubtful',
      text: 'despa',
    });
    expect(sim.emitted('vote:open')[0]).toMatchObject({
      kind: 'doubtful',
      typedText: 'despa',
      answer: { title: 'Despacito', artist: 'Luis Fonsi' },
    });
    expect(sim.pub.vote).toMatchObject({ kind: 'doubtful', typedText: 'despa' });
  });

  it('approved → typed_vote points', () => {
    const sim = doubtful();
    sim.vote('p2', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.pub.reveal).toMatchObject({
      winnerId: 'p1',
      method: 'typed_vote',
      pointsAwarded: 3,
    });
  });

  it('rejected → the song is burned: reveal without points', () => {
    const sim = doubtful();
    sim.vote('p2', 'no');
    expect(sim.state.phase).toBe('REVEAL');
    expect(sim.pub.reveal).toMatchObject({ winnerId: null, method: 'none', pointsAwarded: 0 });
    expect(sim.state.players.find((p) => p.id === 'p1')?.stats.wrong).toBe(1);
  });
});

describe('own songs (SPEC §3.4)', () => {
  const mine = [{ ...TRACKS[0]!, addedBy: 'p1' }];
  it('locks the uploader', () => {
    const sim = new Sim({ tracks: mine, players: 2 });
    sim.startAndListen();
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('own');
    expect(sim.pub.reveal).toBeNull();
  });
  it('is ignored when it would lock every connected player', () => {
    const sim = new Sim({ tracks: mine, players: 2 });
    sim.dispatch({ type: 'START' });
    // p2 dropped before the round started → only p1 is connected
    const solo = new Sim({ tracks: mine, players: 2 });
    solo.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    solo.dispatch({
      type: 'PLAYER_JOIN',
      player: { id: 'p3', name: 'P3', avatar: { emoji: 'x', color: '#000000' } },
    });
    solo.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p3', connected: false });
    solo.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: true });
    solo.dispatch({ type: 'START' });
    solo.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    expect(solo.state.round?.locks.p1).toBe('own');
    // a fresh round where only the uploader is connected ignores the lock
    const alone = new Sim({
      tracks: [...mine, { ...TRACKS[1]!, addedBy: 'p1' }],
      players: 2,
      keepOrder: true,
    });
    alone.startAndListen();
    alone.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    expect(alone.state.phase).toBe('REVEAL'); // p1 locked + p2 gone → nobody can buzz
    alone.until('ROUND_INTRO');
    expect(alone.state.round?.locks.p1).toBeUndefined();
    expect(sim.state.round?.locks.p1).toBe('own');
  });
  it('can be turned off', () => {
    const sim = new Sim({ tracks: mine, players: 2, settings: { ownSongsLocked: false } });
    sim.startAndListen();
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBeNull();
  });
});

describe('connection changes', () => {
  it('buzz winner disconnecting is treated as an answer timeout', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.state.round?.locks.p1).toBe('wrong');
  });

  it('buzz winner gone when the window closes → wrong', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.buzz('p1');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    sim.advance(150);
    expect(sim.state.round?.locks.p1).toBe('wrong');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('everybody able to buzz disconnects → reveal', () => {
    const sim = new Sim({ players: 2 });
    sim.startAndListen();
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    expect(sim.state.phase).toBe('REVEAL');
  });

  it('kicked players disappear from the table', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.dispatch({ type: 'PLAYER_REMOVE', playerId: 'p3' });
    expect(sim.pub.players.map((p) => p.id)).toEqual(['p1', 'p2']);
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p3', connected: true });
    expect(sim.pub.players.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('reconnecting keeps the score', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: true });
    expect(sim.pub.players.find((p) => p.id === 'p1')).toMatchObject({ score: 3, connected: true });
  });
});

describe('host controls (CU-22)', () => {
  it('pause freezes the answer timer and resume restores the remaining time', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    sim.advance(5000);
    sim.dispatch({ type: 'PAUSE' });
    expect(sim.state.phase).toBe('PAUSED');
    expect(sim.pub).toMatchObject({
      pausedFrom: 'ANSWERING',
      deadlineAt: null,
      pausedRemainingMs: 10000,
    });
    expect(sim.timers.size).toBe(0);
    sim.advance(60_000);
    expect(sim.type('p1', 'x')).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
      playerId: 'p1',
    });
    sim.dispatch({ type: 'RESUME' });
    expect(sim.state.phase).toBe('ANSWERING');
    expect(sim.pub.deadlineAt).toBe(sim.now + 10000);
  });

  it('pausing during the snippet stops audio and resume replays the level', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.clearEffects();
    sim.dispatch({ type: 'PAUSE' });
    expect(sim.effects).toContainEqual({ type: 'stop', at: sim.now });
    sim.buzz('p1');
    expect(sim.state.phase).toBe('PAUSED');
    sim.clearEffects();
    sim.dispatch({ type: 'RESUME' });
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.effects).toContainEqual(
      expect.objectContaining({ type: 'play', level: 0, startAt: sim.now + 400 }),
    );
  });

  it('pause/resume during the intro keeps waiting for audio', () => {
    const sim = new Sim();
    sim.dispatch({ type: 'START' });
    sim.dispatch({ type: 'PAUSE' });
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    expect(sim.state.phase).toBe('PAUSED');
    sim.dispatch({ type: 'RESUME' });
    sim.advance(2500);
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
  });

  it('pause/resume is only valid in an active game', () => {
    const sim = new Sim();
    expect(sim.dispatch({ type: 'PAUSE' })).toContainEqual({ type: 'error', code: 'WRONG_PHASE' });
    expect(sim.dispatch({ type: 'RESUME' })).toContainEqual({ type: 'error', code: 'WRONG_PHASE' });
  });

  it('skip reveals without points; next advances reveal → scoreboard → next round', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.clearEffects();
    sim.dispatch({ type: 'SKIP' });
    expect(sim.effects).toContainEqual({ type: 'stop', at: sim.now });
    expect(sim.pub.reveal).toMatchObject({ method: 'none', winnerId: null });
    sim.dispatch({ type: 'NEXT' });
    expect(sim.state.phase).toBe('SCOREBOARD');
    sim.dispatch({ type: 'NEXT' });
    expect(sim.state.phase).toBe('ROUND_INTRO');
    expect(sim.pub.round).toBe(2);
    expect(sim.dispatch({ type: 'NEXT' })).toContainEqual({ type: 'error', code: 'WRONG_PHASE' });
    expect(new Sim().dispatch({ type: 'SKIP' })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
  });

  it('ignores stale timers', () => {
    const sim = new Sim();
    sim.startAndListen();
    const before = sim.state.phase;
    sim.dispatch({ type: 'TIMER_FIRED', id: 'snippet_end', gen: -1 });
    sim.dispatch({ type: 'TIMER_FIRED', id: 'vote', gen: 1 });
    expect(sim.state.phase).toBe(before);
  });
});

describe('game over and ranking (SPEC §3.3)', () => {
  it('ends after the last round with standings and a game_over effect', () => {
    const sim = new Sim({ settings: { songCount: 3 } });
    sim.startAndListen();
    for (let r = 1; r <= 3; r++) {
      if (r > 1) {
        sim.until('ROUND_INTRO');
        sim.dispatch({ type: 'AUDIO_LOADED', round: r });
        sim.until('SNIPPET_PLAYING');
        sim.advance(500 + r * 100);
      }
      sim.win(r === 2 ? 'p2' : 'p1');
      sim.type(r === 2 ? 'p2' : 'p1', sim.currentTrack.title);
    }
    sim.until('SCOREBOARD');
    sim.until('GAME_OVER');
    const over = sim.emitted('game:over')[0]!;
    expect(over.scores.map((s) => [s.playerId, s.score, s.position])).toEqual([
      ['p1', 6, 1],
      ['p2', 3, 2],
      ['p3', 0, 3],
    ]);
    expect(over.podium).toHaveLength(3);
    const fx = sim.effects.find((e) => e.type === 'game_over') as Extract<
      Effect,
      { type: 'game_over' }
    >;
    expect(fx.rounds).toHaveLength(3);
    expect(fx.players.find((p) => p.id === 'p1')?.stats.correctTyped).toBe(2);
    expect(sim.timers.size).toBe(0);
    expect(sim.pub.standings?.[0]?.playerId).toBe('p1');
  });

  it('ties are broken by the lower average reaction; full ties share the position', () => {
    const sim = new Sim({ settings: { songCount: 3 }, players: 4 });
    sim.startAndListen(); // reaction ≈ 100 ms
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'AUDIO_LOADED', round: 2 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(900); // reaction ≈ 500 ms
    sim.win('p2');
    sim.type('p2', sim.currentTrack.title);
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'SKIP' });
    sim.until('GAME_OVER');
    const standings = sim.pub.standings!;
    expect(standings.map((s) => [s.playerId, s.position])).toEqual([
      ['p1', 1],
      ['p2', 2],
      ['p3', 3],
      ['p4', 3],
    ]);
    expect(standings[0]!.avgReactionMs).toBe(100);
    expect(standings[2]!.avgReactionMs).toBeNull();
  });
});

describe('purity', () => {
  it('never mutates the input state', () => {
    const state = createEngine({ settings: parseSettings({ songCount: 3 }), tracks: TRACKS });
    const frozen = structuredClone(state);
    const ctx = { now: 1000, rng: () => 0.3 };
    const a = reduce(
      state,
      {
        type: 'PLAYER_JOIN',
        player: { id: 'a', name: 'A', avatar: { emoji: 'x', color: '#000000' } },
      },
      ctx,
    );
    expect(state).toEqual(frozen);
    const b = reduce(
      a.state,
      {
        type: 'PLAYER_JOIN',
        player: { id: 'b', name: 'B', avatar: { emoji: 'x', color: '#000000' } },
      },
      ctx,
    );
    const before = structuredClone(b.state);
    reduce(b.state, { type: 'START' }, ctx);
    expect(b.state).toEqual(before);
    expect(toPublicState(b.state, 1000).phase).toBe('LOBBY');
  });
});

describe('solo game (ADR-011)', () => {
  it('a single player can play a whole match: wins rounds and own songs stay open', () => {
    const tracks = TRACKS.map((t) => ({ ...t, addedBy: 'p1' }));
    const sim = new Sim({ players: 1, tracks, settings: { songCount: 3 } });
    sim.startAndListen();
    expect(sim.pub.players[0]?.lockedReason).toBeNull();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    expect(sim.state.players[0]?.score).toBe(3);
    // A hum with nobody else to vote is approved (ADR-009).
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'AUDIO_LOADED', round: 2 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(500);
    sim.win('p1');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    sim.until('REVEAL');
    expect(sim.state.history[1]?.winnerId).toBe('p1');
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'SKIP' });
    sim.until('GAME_OVER');
    expect(sim.pub.standings?.map((s) => s.playerId)).toEqual(['p1']);
  });
});

describe('rematch (ADR-011)', () => {
  function playToEnd(sim: Sim) {
    sim.startAndListen();
    for (let r = 1; r <= sim.state.queue.length; r++) {
      if (r > 1) {
        sim.until('ROUND_INTRO');
        sim.dispatch({ type: 'AUDIO_LOADED', round: r });
        sim.until('SNIPPET_PLAYING');
        sim.advance(500);
      }
      sim.win('p1');
      sim.type('p1', sim.currentTrack.title);
    }
    sim.until('GAME_OVER');
  }

  it('only works from GAME_OVER', () => {
    const sim = new Sim();
    expect(sim.dispatch({ type: 'REMATCH' })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
    sim.startAndListen();
    expect(sim.dispatch({ type: 'REMATCH' })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
  });

  it('goes back to the lobby with the same players and pool, scores reset', () => {
    const sim = new Sim({ players: 3, settings: { songCount: 3 } });
    playToEnd(sim);
    sim.dispatch({ type: 'PLAYER_REMOVE', playerId: 'p3' });
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    const fx = sim.dispatch({ type: 'REMATCH' });
    expect(sim.state.phase).toBe('LOBBY');
    expect(fx).toContainEqual(
      expect.objectContaining({
        type: 'emit',
        msg: expect.objectContaining({ event: 'room:phase' }),
      }),
    );
    // Whoever left is gone; a disconnected player keeps the seat to come back.
    expect(sim.state.players.map((p) => [p.id, p.score, p.connected])).toEqual([
      ['p1', 0, true],
      ['p2', 0, false],
    ]);
    expect(sim.state.players[0]?.stats.correctTyped).toBe(0);
    expect(sim.state.pool).toHaveLength(TRACKS.length);
    expect(sim.state.played).toHaveLength(3);
    expect(sim.pub).toMatchObject({
      round: 0,
      standings: null,
      reveal: null,
      trackCount: TRACKS.length,
      playedTrackCount: 3,
    });
    // New people can join again and songs can be added.
    sim.join('p4');
    expect(sim.state.players).toHaveLength(3);
    expect(sim.dispatch({ type: 'ADD_TRACKS', tracks: [] })).toEqual([]);
  });

  it('skipPlayed leaves out the songs already heard; mixing everything may repeat them', () => {
    const sim = new Sim({ settings: { songCount: 3 } });
    playToEnd(sim);
    const first = sim.state.queue.map((t) => t.id);
    sim.dispatch({ type: 'REMATCH' });
    sim.dispatch({ type: 'START', skipPlayed: true });
    const second = sim.state.queue.map((t) => t.id);
    expect(second).toHaveLength(3);
    expect(second.some((id) => first.includes(id))).toBe(false);

    // Third match: the 6 tracks are all played, so only "mix everything" can start.
    for (let r = 1; r <= 3; r++) {
      if (r > 1) {
        sim.until('ROUND_INTRO');
        sim.dispatch({ type: 'AUDIO_LOADED', round: r });
      }
      sim.until('ROUND_INTRO');
      sim.dispatch({ type: 'SKIP' });
    }
    sim.until('GAME_OVER');
    sim.dispatch({ type: 'REMATCH' });
    expect(sim.pub.playedTrackCount).toBe(6);
    expect(sim.dispatch({ type: 'START', skipPlayed: true })).toContainEqual({
      type: 'error',
      code: 'NO_FRESH_TRACKS',
    });
    expect(sim.state.phase).toBe('LOBBY');
    sim.dispatch({ type: 'START' });
    expect(sim.state.phase).toBe('ROUND_INTRO');
    expect(sim.state.queue).toHaveLength(3);
  });

  it('with fewer fresh songs than songCount it plays the ones left, plus any added after', () => {
    const sim = new Sim({ settings: { songCount: 4 } });
    playToEnd(sim);
    sim.dispatch({ type: 'REMATCH' });
    expect(sim.pub.trackCount - sim.pub.playedTrackCount).toBe(2);
    sim.dispatch({
      type: 'ADD_TRACKS',
      tracks: [{ id: 't7', title: 'Tren al Sur', artist: 'Los Prisioneros' }],
    });
    sim.dispatch({ type: 'START', skipPlayed: true });
    expect(sim.state.queue).toHaveLength(3);
    expect(sim.state.queue.map((t) => t.id)).toContain('t7');
  });
});

describe('"seguimos": everybody moves on together (ADR-014)', () => {
  function revealed(players = 3) {
    const sim = new Sim({ players });
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    expect(sim.state.phase).toBe('REVEAL');
    return sim;
  }

  it('the reveal waits for every connected player, then shows the scoreboard', () => {
    const sim = revealed(3);
    expect(sim.pub.deadlineAt).toBeNull();
    sim.advance(60_000);
    expect(sim.state.phase).toBe('REVEAL');
    sim.dispatch({ type: 'READY', playerId: 'p1' });
    sim.dispatch({ type: 'READY', playerId: 'p1' }); // twice counts once
    sim.dispatch({ type: 'READY', playerId: 'p3' });
    expect(sim.pub.readyIds).toEqual(['p1', 'p3']);
    expect(sim.state.phase).toBe('REVEAL');
    sim.dispatch({ type: 'READY', playerId: 'p2' });
    expect(sim.state.phase).toBe('SCOREBOARD');
    expect(sim.pub.readyIds).toEqual([]);
    sim.advance(sim.state.config.scoreboardMs);
    expect(sim.state.phase).toBe('ROUND_INTRO');
    expect(sim.pub.round).toBe(2);
  });

  it('a player who leaves or drops does not block the rest', () => {
    const sim = revealed(3);
    sim.dispatch({ type: 'READY', playerId: 'p1' });
    sim.dispatch({ type: 'READY', playerId: 'p2' });
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p3', connected: false });
    expect(sim.state.phase).toBe('SCOREBOARD');
  });

  it('with nobody connected the reveal waits for them to come back', () => {
    const sim = revealed(1);
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: false });
    expect(sim.state.phase).toBe('REVEAL');
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p1', connected: true });
    sim.dispatch({ type: 'READY', playerId: 'p1' });
    expect(sim.state.phase).toBe('SCOREBOARD');
  });

  it('only during the reveal; the host can still move on alone', () => {
    const sim = new Sim();
    sim.startAndListen();
    expect(sim.dispatch({ type: 'READY', playerId: 'p1' })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
      playerId: 'p1',
    });
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    sim.dispatch({ type: 'NEXT' });
    expect(sim.state.phase).toBe('SCOREBOARD');
  });

  it('pausing keeps who was ready; resuming with everyone ready moves on', () => {
    const sim = revealed(2);
    sim.dispatch({ type: 'READY', playerId: 'p1' });
    sim.dispatch({ type: 'PAUSE' });
    expect(sim.pub.readyIds).toEqual(['p1']);
    expect(sim.dispatch({ type: 'READY', playerId: 'p2' })).toContainEqual(
      expect.objectContaining({ code: 'WRONG_PHASE' }),
    );
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p2', connected: false });
    sim.dispatch({ type: 'RESUME' });
    expect(sim.state.phase).toBe('SCOREBOARD');
  });
});

describe('hum confirmation (ADR-014)', () => {
  /** Round 1: p1 scores 3 typing. Round 2: p1 hums and the group approves the hum. */
  function confirming(opts: { tracks?: EngineTrack[]; players?: number } = {}) {
    const sim = new Sim({ keepOrder: true, players: opts.players ?? 3, ...opts });
    sim.startAndListen();
    sim.win('p1');
    sim.type('p1', sim.currentTrack.title);
    sim.until('ROUND_INTRO');
    sim.dispatch({ type: 'AUDIO_LOADED', round: 2 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(sim.state.config.playLeadMs + 100);
    sim.win('p1');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    sim.clearEffects();
    for (const id of sim.state.round?.vote?.eligible ?? []) sim.vote(id, 'yes');
    return sim;
  }

  it('shows and plays the song while the group confirms it', () => {
    const sim = confirming();
    expect(sim.state.phase).toBe('VOTING');
    expect(sim.emitted('vote:open')[0]).toMatchObject({
      kind: 'hum_confirm',
      subjectId: 'p1',
      eligibleIds: ['p2', 'p3'],
      answer: { title: 'Tusa', artist: 'KAROL G' },
    });
    expect(sim.pub.vote).toMatchObject({ kind: 'hum_confirm', answer: { title: 'Tusa' } });
    expect(sim.pub.reveal).toBeNull();
    expect(sim.effects).toContainEqual(
      expect.objectContaining({ type: 'play', round: 2, level: null, offsetMs: 0 }),
    );
  });

  it('confirmed: scores and reveals without restarting the song', () => {
    const sim = confirming();
    sim.clearEffects();
    sim.vote('p2', 'yes');
    sim.vote('p3', 'yes');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p1', method: 'hum', pointsAwarded: 3 });
    expect(sim.score('p1')).toBe(6);
    expect(sim.effects.some((e) => e.type === 'play' || e.type === 'stop')).toBe(false);
  });

  it('a tie or nobody voting keeps the approved hum', () => {
    const tie = confirming();
    tie.vote('p2', 'yes');
    tie.advance(12_000);
    expect(tie.pub.reveal?.winnerId).toBe('p1');
    const nobody = confirming();
    nobody.advance(12_000);
    expect(nobody.pub.reveal?.winnerId).toBe('p1');
  });

  it('rejected: the hummer loses a point and the round is played again with another song', () => {
    const sim = confirming();
    sim.clearEffects();
    sim.vote('p2', 'no');
    expect(sim.emitted('vote:result')[0]).toMatchObject({
      kind: 'hum_confirm',
      approved: false,
      subjectId: 'p1',
    });
    expect(sim.score('p1')).toBe(2);
    expect(sim.state.players.find((p) => p.id === 'p1')?.stats.wrong).toBe(1);
    expect(sim.state.phase).toBe('ROUND_INTRO');
    expect(sim.pub.round).toBe(2);
    expect(sim.pub.totalRounds).toBe(3);
    expect(sim.currentTrack.id).toBe('t4'); // first song of the pool not used yet
    expect(sim.state.queue.map((t) => t.id)).toEqual(['t1', 't4', 't3']);
    expect(sim.state.burned.map((t) => t.id)).toEqual(['t2']);
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('hum_fake');
    expect(sim.effects).toContainEqual({ type: 'prepare_audio', round: 2, trackId: 't4' });
    expect(sim.emitted('round:reveal')).toHaveLength(0);

    // p1 cannot buzz in the replay; the others play it normally
    sim.dispatch({ type: 'AUDIO_LOADED', round: 2 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(sim.state.config.playLeadMs + 100);
    sim.buzz('p1');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    sim.win('p2');
    sim.type('p2', 'persiana americana');
    expect(sim.pub.reveal).toMatchObject({ round: 2, winnerId: 'p2' });

    sim.until('GAME_OVER');
    const over = sim.effects.find((e) => e.type === 'game_over');
    expect(over && over.type === 'game_over' && over.tracks.map((t) => t.id)).toEqual([
      't1',
      't4',
      't3',
      't2',
    ]);
    sim.dispatch({ type: 'REMATCH' });
    expect(sim.pub.playedTrackCount).toBe(4);
  });

  it('rejected with no spare song: the round ends with nobody scoring', () => {
    const sim = confirming({ tracks: TRACKS.slice(0, 3) });
    sim.vote('p2', 'no');
    expect(sim.score('p1')).toBe(2);
    expect(sim.pub.reveal).toMatchObject({ round: 2, winnerId: null, method: 'none' });
  });
});

describe('judge (ADR-015)', () => {
  function judged(
    opts: {
      mode?: 'rotate' | 'fixed';
      judgeId?: string;
      players?: number;
      tracks?: EngineTrack[];
    } = {},
  ) {
    const sim = new Sim({
      keepOrder: true,
      players: opts.players ?? 4,
      settings: { judgeMode: opts.mode ?? 'fixed', judgeId: opts.judgeId ?? 'p4' },
      ...(opts.tracks ? { tracks: opts.tracks } : {}),
    });
    return sim;
  }

  /** p1 buzzes and hums; voters are p2 and p3 (p4 judges). */
  function hummingWithJudge() {
    const sim = judged();
    sim.startAndListen();
    sim.win('p1');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    sim.clearEffects();
    return sim;
  }

  const verdict = (sim: Sim, playerId: string | null, value: 'yes' | 'no', asHost = false) =>
    sim.dispatch({ type: 'JUDGE_VERDICT', playerId, asHost, value });

  it('a fixed judge cannot buzz, gets the song privately and is left out of the podium', () => {
    const sim = judged();
    sim.dispatch({ type: 'START' });
    expect(sim.pub.judgeId).toBe('p4');
    expect(sim.pub.players.find((p) => p.id === 'p4')?.lockedReason).toBe('judge');
    expect(sim.effects).toContainEqual({
      type: 'judge_track',
      round: 1,
      playerId: 'p4',
      trackId: 't1',
    });
    expect(leaksTitle(sim.pub, 'Despacito')).toBe(false);
    sim.dispatch({ type: 'AUDIO_LOADED', round: 1 });
    sim.until('SNIPPET_PLAYING');
    sim.advance(sim.state.config.playLeadMs + 100);
    sim.buzz('p4');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    sim.until('GAME_OVER', 600_000);
    expect(sim.pub.standings?.map((x) => x.playerId)).not.toContain('p4');
  });

  it('a fixed judge has to be chosen, connected and not alone', () => {
    const none = judged({ judgeId: 'ghost' });
    expect(none.dispatch({ type: 'START' })).toContainEqual({ type: 'error', code: 'NO_JUDGE' });
    const alone = judged({ players: 1, judgeId: 'p1' });
    expect(alone.dispatch({ type: 'START' })).toContainEqual({ type: 'error', code: 'NO_JUDGE' });
  });

  it('the host sets the judge in the lobby only', () => {
    const sim = new Sim({ players: 3 });
    sim.dispatch({ type: 'SET_JUDGE', mode: 'fixed', judgeId: 'p2' });
    expect(sim.pub.settings).toMatchObject({ judgeMode: 'fixed', judgeId: 'p2' });
    expect(sim.dispatch({ type: 'SET_JUDGE', mode: 'fixed', judgeId: 'ghost' })).toContainEqual({
      type: 'error',
      code: 'NO_JUDGE',
    });
    sim.dispatch({ type: 'SET_JUDGE', mode: 'rotate', judgeId: 'p2' });
    expect(sim.pub.settings).toMatchObject({ judgeMode: 'rotate', judgeId: null });
    sim.dispatch({ type: 'START' });
    expect(sim.dispatch({ type: 'SET_JUDGE', mode: 'none', judgeId: null })).toContainEqual({
      type: 'error',
      code: 'WRONG_PHASE',
    });
  });

  it('rotates in join order, prefers whoever added the song and skips solo rounds', () => {
    const tracks = TRACKS.map((t) => (t.id === 't2' ? { ...t, addedBy: 'p3' } : t));
    const sim = judged({ mode: 'rotate', players: 3, tracks });
    sim.dispatch({ type: 'START' });
    const judges: (string | null)[] = [];
    for (let round = 1; round <= 3; round++) {
      sim.until('ROUND_INTRO');
      judges.push(sim.pub.judgeId);
      sim.dispatch({ type: 'SKIP' });
    }
    expect(judges).toEqual(['p1', 'p3', 'p2']); // t2 was added by p3

    const solo = judged({ mode: 'rotate', players: 1 });
    solo.dispatch({ type: 'START' });
    expect(solo.pub.judgeId).toBeNull();
  });

  it('the voters get Sí / No sé / No and never see the song; a clear majority decides', () => {
    const yes = hummingWithJudge();
    expect(yes.pub.vote).toMatchObject({ kind: 'hum', eligibleIds: ['p2', 'p3'], unsure: 0 });
    expect(yes.pub.vote?.answer).toBeUndefined();
    yes.vote('p2', 'yes');
    yes.vote('p3', 'yes');
    expect(yes.pub.reveal).toMatchObject({ winnerId: 'p1', method: 'hum', pointsAwarded: 3 });
    expect(yes.emitted('vote:open')).toHaveLength(0); // no second confirmation vote

    const no = hummingWithJudge();
    no.vote('p2', 'no');
    expect(no.state.phase).toBe('VOTING'); // 1 of 2 is not a clear majority with a judge
    no.vote('p3', 'no');
    expect(no.emitted('vote:result')[0]).toMatchObject({ approved: false, decidedBy: 'group' });
    expect(no.state.phase).toBe('SNIPPET_PLAYING');
    expect(no.currentTrack.id).toBe('t1'); // the same song keeps playing for the rest
    expect(no.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('wrong');
  });

  it('"No sé", a tie or nobody voting hands it to the judge, with no time limit', () => {
    const unsure = hummingWithJudge();
    unsure.vote('p2', 'unsure');
    unsure.vote('p3', 'yes');
    expect(unsure.state.phase).toBe('JUDGING');
    expect(unsure.pub.deadlineAt).toBeNull();
    unsure.advance(120_000);
    expect(unsure.state.phase).toBe('JUDGING');
    expect(verdict(unsure, 'p2', 'yes')).toContainEqual(
      expect.objectContaining({ code: 'NOT_JUDGE' }),
    );
    verdict(unsure, 'p4', 'yes');
    expect(unsure.emitted('vote:result').at(-1)).toMatchObject({
      approved: true,
      decidedBy: 'judge',
    });
    expect(unsure.pub.reveal).toMatchObject({ winnerId: 'p1', method: 'hum' });

    const tie = hummingWithJudge();
    tie.vote('p2', 'yes');
    tie.vote('p3', 'no');
    expect(tie.state.phase).toBe('JUDGING');

    const nobody = hummingWithJudge();
    nobody.advance(12_000);
    expect(nobody.state.phase).toBe('JUDGING');
  });

  it('the judge saying no: -1, locked and the same song goes on', () => {
    const sim = hummingWithJudge();
    sim.state.players.find((p) => p.id === 'p1')!.score = 3;
    sim.vote('p2', 'unsure');
    sim.vote('p3', 'unsure');
    verdict(sim, 'p4', 'no');
    expect(sim.score('p1')).toBe(2);
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.currentTrack.id).toBe('t1');
    expect(sim.state.burned).toEqual([]);
  });

  it('with only the judge left to decide (2 players) the vote goes straight to them', () => {
    const sim = judged({ players: 2, judgeId: 'p2' });
    sim.startAndListen();
    sim.win('p1');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    expect(sim.state.phase).toBe('JUDGING');
  });

  it('doubtful answers go to the judge only and a rejection does not burn the song', () => {
    const sim = judged();
    sim.startAndListen();
    sim.win('p1');
    sim.clearEffects();
    sim.type('p1', 'despa');
    expect(sim.state.phase).toBe('JUDGING');
    expect(sim.pub.vote).toMatchObject({ kind: 'doubtful', typedText: 'despa' });
    expect(sim.pub.vote?.answer).toBeUndefined();
    expect(sim.emitted('vote:open')).toHaveLength(0);
    expect(leaksTitle(sim.effects, 'Despacito')).toBe(false);
    verdict(sim, 'p4', 'no');
    expect(sim.state.phase).toBe('SNIPPET_PLAYING');
    expect(sim.pub.players.find((p) => p.id === 'p1')?.lockedReason).toBe('wrong');

    sim.advance(600);
    sim.win('p2');
    sim.type('p2', 'despa');
    verdict(sim, 'p4', 'yes');
    expect(sim.pub.reveal).toMatchObject({ winnerId: 'p2', method: 'typed_vote' });
  });

  it('if the judge drops, the host decides, unless the host is the one being judged', () => {
    const sim = hummingWithJudge();
    sim.vote('p2', 'unsure');
    sim.vote('p3', 'unsure');
    expect(verdict(sim, null, 'yes', true)).toContainEqual(
      expect.objectContaining({ code: 'NOT_JUDGE' }),
    );
    sim.dispatch({ type: 'PLAYER_CONNECTION', playerId: 'p4', connected: false });
    expect(verdict(sim, 'p1', 'yes', true)).toContainEqual(
      expect.objectContaining({ code: 'NOT_JUDGE' }),
    );
    verdict(sim, null, 'yes', true);
    expect(sim.pub.reveal?.winnerId).toBe('p1');
  });

  it('"No sé" is not a vote without a judge', () => {
    const sim = new Sim();
    sim.startAndListen();
    sim.win('p1');
    sim.dispatch({ type: 'ANSWER_HUM', playerId: 'p1' });
    expect(sim.vote('p2', 'unsure')).toContainEqual(
      expect.objectContaining({ code: 'BAD_PAYLOAD' }),
    );
  });
});
