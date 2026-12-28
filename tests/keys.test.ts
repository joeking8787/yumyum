// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, botsForSeed } from '../src/game/engine';
import { KeyHunt } from '../src/game/keys';
import { quantize } from '../src/game/prng';

const human = { name: 'A', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' };
const start = (humans = 1, opts = {}) => { const e = new Engine({ mode: 'classic', seed: 10, humans: [human, { ...human, color: '#A8E6CF' }].slice(0, humans), bots: [], ...opts }); return { e, k: new KeyHunt(e, 1) }; };
/** One tick with everyone circling safely at home. */
const tick = (e, k) => { for (const p of e.humans()) e.steer(p.id, quantize(p.angle + 1)); e.step(); return k.step(); };
const until = (e, k, sec) => { while (e.state.elapsedSec < sec) tick(e, k); };

test('first key at 20 s, far away and on free ground', () => {
  const { e, k } = start(); until(e, k, 19.9); assert.equal(k.spot, null); until(e, k, 20.1); assert.ok(k.spot);
  const p = e.entity(1); assert.ok(Math.hypot(k.spot.x - p.x, k.spot.y - p.y) >= 590); assert.equal(e.grid.owner(k.spot.x, k.spot.y), 0);
});
test('claiming the ground wins it, and the next comes 45 s later, three at most', () => {
  const { e, k } = start();
  for (let n = 1; n <= 3; n++) { until(e, k, n === 1 ? 20.1 : e.state.elapsedSec + 45.2); assert.ok(k.spot); e.grid.disc(1, k.spot.x, k.spot.y, 30); assert.equal(tick(e, k), 'won'); assert.equal(k.won, n); assert.equal(k.spot, null); }
  until(e, k, e.state.elapsedSec + 60); assert.equal(k.spot, null);
});
test('a key in a rival turf waits, then comes with that turf', () => {
  const { e, k } = start(2); until(e, k, 20.1); const s = { ...k.spot };
  e.grid.disc(2, s.x, s.y, 30); tick(e, k); assert.deepEqual({ ...k.spot }, s); assert.equal(k.won, 0);
  e.grid.transfer(2, 1, 1, 0, 0); tick(e, k); assert.equal(k.won, 1);
});
test('Blitz has one key, at 10 s', () => {
  const { e, k } = start(1, { mode: 'blitz' }); until(e, k, 9.9); assert.equal(k.spot, null); until(e, k, 10.1); assert.ok(k.spot);
  e.grid.disc(1, k.spot.x, k.spot.y, 30); tick(e, k); until(e, k, 59); assert.equal(k.won, 1); assert.equal(k.spot, null);
});
test('a key reached by the shrinking wall moves inside it', () => {
  const { e, k } = start(1, { mode: 'shrink' }); let moved = 0, last = null;
  while (e.state.phase === 'playing' && e.state.arenaRadius > 700) {
    e.entity(1).x = e.entity(1).y = 0; tick(e, k);
    if (k.spot) { assert.notEqual(e.grid.owner(k.spot.x, k.spot.y), 255); if (last && last.x !== k.spot.x) moved++; last = { ...k.spot }; }
  }
  assert.ok(moved > 0);
});
test('keys fit on the smallest map', () => {
  for (let seed = 0; seed < 30; seed++) { const { e, k } = start(1, { seed, size: 'small' }); until(e, k, 20.1); assert.ok(k.spot, `seed ${seed}`); const p = e.entity(1); assert.ok(Math.hypot(k.spot.x - p.x, k.spot.y - p.y) >= 290); }
});
test('the same match has the same spots', () => {
  const spot = () => { const { e, k } = start(); until(e, k, 20.1); return { ...k.spot }; }; assert.deepEqual(spot(), spot());
});
test('keys never change the match', () => {
  const play = (withKeys) => { const e = new Engine({ mode: 'classic', seed: 105, humans: [human], bots: botsForSeed(105, 'classic') }), k = new KeyHunt(e, 1); for (let i = 0; i < 3600; i++) { e.step(); if (withKeys) k.step(); } return [...e.grid.counts]; };
  assert.deepEqual(play(true), play(false));
});
test('no key appears while the player is knocked out', () => {
  const { e, k } = start(); until(e, k, 19); e.entity(1).alive = false; for (let i = 0; i < 300; i++) { e.step(); assert.equal(k.step(), null); }
  e.entity(1).alive = true; assert.equal(k.step(), 'appeared');
});
test('booping whoever holds the key wins it, even on the half that is freed', () => {
  // side: how far past the key the turf's middle sits, seen from the winner. by: who does the booping.
  for (const [side, by] of [[-40, 1], [40, 1], [40, 2]]) {
    const { e, k } = start(2), lose = e.entity(3 - by), win = e.entity(by); until(e, k, 20.1);
    const s = k.spot, L = Math.hypot(s.x, s.y), u = [-s.x / L, -s.y / L], n = [-u[1], u[0]], at = (d, m = 0) => ({ x: s.x + u[0] * (side + d) + n[0] * m, y: s.y + u[1] * (side + d) + n[1] * m });
    if (by === 1) { e.grid.clear(2); e.grid.disc(2, at(0).x, at(0).y, 90); tick(e, k); assert.equal(k.won, 0); } else e.grid.clear(1), e.grid.disc(1, at(0).x + u[0] * 200, at(0).y + u[1] * 200, 60);
    // The loser is out on a straight ribbon, and the winner drives across it.
    lose.shieldTimer = win.shieldTimer = 0; Object.assign(lose, at(400)); lose.angle = Math.atan2(u[1], u[0]); e.target[lose.id] = lose.angle; lose.trail = Array.from({ length: 41 }, (_, i) => at(i * 10));
    Object.assign(win, at(170, 40)); win.angle = Math.atan2(-n[1], -n[0]); e.target[win.id] = win.angle; win.trail = [];
    let boop = false; for (let i = 0; i < 25; i++) { e.step(); const events = e.takeEvents(); boop ||= events.some((v) => v.t === 'kill' && v.id === lose.id && v.by === by); k.step(events); }
    assert.ok(boop, 'the boop happened'); assert.equal(k.won, by === 1 ? 1 : 0, `side ${side}, by ${by}`);
  }
});
