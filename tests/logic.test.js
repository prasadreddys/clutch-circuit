import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, toggleSwitch, spawnPacket, step, clampLane, roundFor, speedForRound, addLeaderboardEntry } from '../src/logic.js';

test('clampLane bounds', () => { assert.equal(clampLane(-2), 0); assert.equal(clampLane(9), 2); assert.equal(clampLane(1), 1); });
test('toggle cycles 0,-1,1,0 and rejects bad index', () => {
  const g = createGame(() => 0.5);
  assert.equal(toggleSwitch(g, 0, 1), -1); assert.equal(toggleSwitch(g, 0, 1), 1);
  assert.equal(toggleSwitch(g, 0, 1), 0); assert.equal(toggleSwitch(g, 9, 0), null);
});
test('spawn never starts on target lane', () => {
  for (let i = 0; i < 50; i++) { const g = createGame(Math.random); const p = spawnPacket(g); assert.notEqual(p.lane, p.target); }
});
test('junction switch routes packet to target and scores with combo', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999;
  const p = spawnPacket(g); p.lane = 0; p.target = 1; p.x = 0.35;
  g.switches[0][0] = 1;
  let events = [];
  for (let i = 0; i < 200 && !events.length; i++) events = step(g, 0.05);
  assert.equal(p.lane, 1); assert.equal(g.delivered, 1); assert.equal(g.score, 10); assert.equal(g.combo, 1);
});
test('wrong core costs a life and resets combo', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999; g.combo = 4;
  const p = spawnPacket(g); p.lane = 0; p.target = 2; p.x = 0.99;
  step(g, 0.1);
  assert.equal(g.lives, 2); assert.equal(g.combo, 0); assert.equal(g.missed, 1);
});
test('speed and round rise over time', () => {
  assert.equal(roundFor(0), 1); assert.equal(roundFor(20), 2); assert.equal(roundFor(89), 5);
  assert.ok(speedForRound(5) > speedForRound(1));
});
test('game ends at zero lives', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999; g.lives = 1;
  const p = spawnPacket(g); p.lane = 0; p.target = 1; p.x = 0.99;
  const ev = step(g, 0.1);
  assert.equal(g.over, true); assert.ok(ev.some(e => e.type === 'over'));
});
test('leaderboard sorts, caps 10, cleans initials', () => {
  let b = [];
  for (let i = 0; i < 12; i++) b = addLeaderboardEntry(b, 'a!b2c3', i * 10);
  assert.equal(b.length, 10); assert.equal(b[0].score, 110); assert.equal(b[0].initials, 'AB2');
});

import { spawnIntervalForRound, RUN_SECONDS } from '../src/logic.js';

test('spawn interval shrinks each round and floors at 0.85s', () => {
  assert.equal(spawnIntervalForRound(1), 1.9);
  assert.ok(spawnIntervalForRound(3) < spawnIntervalForRound(2));
  assert.equal(spawnIntervalForRound(20), 0.85);
});
test('two junctions can chain a packet across two lanes', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999;
  const p = spawnPacket(g); p.lane = 0; p.target = 2; p.x = 0.3;
  g.switches[0][0] = 1; g.switches[1][1] = 1;
  for (let i = 0; i < 300 && !g.delivered && !g.missed; i++) step(g, 0.05);
  assert.equal(g.delivered, 1); assert.equal(p.lane, 2);
});
test('edge lane switch clamps instead of leaving the board', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999;
  const p = spawnPacket(g); p.lane = 0; p.target = 0; p.x = 0.35;
  g.switches[0][0] = -1;
  step(g, 0.1);
  assert.equal(p.lane, 0);
});
test('no spawns after run time and game ends once packets drain', () => {
  const g = createGame(() => 0.5); g.elapsed = RUN_SECONDS - 0.05; g.spawnTimer = 0;
  step(g, 0.1); // crosses 90s; spawn guard uses elapsed < RUN_SECONDS after increment
  const countAt90 = g.packets.length;
  for (let i = 0; i < 200 && !g.over; i++) step(g, 0.1);
  assert.equal(g.over, true);
  assert.ok(countAt90 <= 1);
});
test('step is a no-op after game over and for non-positive dt', () => {
  const g = createGame(() => 0.5); g.over = true;
  assert.deepEqual(step(g, 1), []); assert.equal(g.elapsed, 0);
  const h = createGame(() => 0.5);
  assert.deepEqual(step(h, 0), []); assert.equal(h.elapsed, 0);
});
test('combo points cap at 80 per delivery', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999; g.combo = 20;
  const p = spawnPacket(g); p.lane = 1; p.target = 1; p.x = 0.99;
  const ev = step(g, 0.1);
  assert.equal(ev[0].points, 80); assert.equal(g.bestCombo, 21);
});
test('leaderboard floors negative and fractional scores', () => {
  const b = addLeaderboardEntry(addLeaderboardEntry([], 'ab', -50), 'cd', 12.9);
  assert.equal(b[0].score, 12); assert.equal(b[1].score, 0);
});
test('full 90s simulation terminates with consistent counters', () => {
  let seed = 42;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const g = createGame(rng);
  for (let i = 0; i < 4000 && !g.over; i++) step(g, 0.05);
  assert.equal(g.over, true);
  assert.ok(g.delivered + g.missed > 0);
  assert.equal(g.lives, 3 - g.missed > 0 ? 3 - g.missed : g.lives);
  assert.ok(g.score >= 0);
});

test('toggle rejects non-integer and NaN indices without throwing', () => {
  const g = createGame(() => 0.5);
  assert.equal(toggleSwitch(g, 0.5, 1), null);
  assert.equal(toggleSwitch(g, NaN, 0), null);
  assert.equal(toggleSwitch(g, 0, '1'), null);
  assert.deepEqual(g.switches, [[0, 0, 0], [0, 0, 0]]);
});
test('step ignores NaN and infinite dt', () => {
  const g = createGame(() => 0.5);
  assert.deepEqual(step(g, NaN), []); assert.deepEqual(step(g, Infinity), []);
  assert.equal(g.elapsed, 0); assert.equal(g.over, false);
});
test('spawn stays in range for degenerate rng values', () => {
  for (const v of [1, -1, NaN, Infinity]) {
    const p = spawnPacket(createGame(() => v));
    assert.ok(p.lane >= 0 && p.lane <= 2 && p.target >= 0 && p.target <= 2);
    assert.notEqual(p.lane, p.target);
  }
});
test('simultaneous misses clamp lives at zero', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 999; g.lives = 1;
  for (let i = 0; i < 3; i++) { const p = spawnPacket(g); p.lane = 0; p.target = 2; p.x = 0.99; }
  const ev = step(g, 0.1);
  assert.equal(g.lives, 0); assert.equal(g.missed, 3); assert.equal(g.over, true);
  assert.ok(ev.filter(e => e.type === 'missed').every(e => e.lives >= 0));
});
test('leaderboard tolerates malformed board and NaN score', () => {
  const b = addLeaderboardEntry([{ initials: 'toolongname', score: 5 }, null, { initials: 7, score: 9 }], 'ab', NaN);
  assert.equal(b.length, 2); assert.equal(b[0].initials, 'TOO'); assert.equal(b[1].score, 0);
  assert.equal(addLeaderboardEntry(null, 'xy', 3)[0].score, 3);
});
test('spawn cadence keeps sub-frame remainder without banking a backlog', () => {
  const g = createGame(() => 0.5); g.spawnTimer = 0.01;
  step(g, 0.05);
  assert.equal(g.packets.length, 1);
  assert.ok(Math.abs(g.spawnTimer - 1.86) < 1e-9);
  const h = createGame(() => 0.5); h.spawnTimer = -30;
  step(h, 0.05);
  assert.equal(h.packets.length, 1); assert.equal(h.spawnTimer, 0.05);
});
test('round and speed floor at round 1 for out-of-range input', () => {
  assert.equal(roundFor(-5), 1); assert.equal(roundFor(NaN), 1);
  assert.equal(speedForRound(0), speedForRound(1));
  assert.equal(spawnIntervalForRound(0), spawnIntervalForRound(1));
  assert.equal(clampLane(NaN), 0);
});
