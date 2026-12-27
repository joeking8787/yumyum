// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepBoost } from '../src/game/boost';
import { Engine } from '../src/game/engine';
import { quantize } from '../src/game/prng';
import { GuestLink, HostLink } from '../src/net/webrtcQr';

const human = { name: 'A', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' };
const run = (b, edge, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) stepBoost(b, edge, 1 / 60); return b; };
const fresh = () => ({ boost: 0, edgeSec: 0, offSec: 0 });
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} vs ${b}`);

test('waits 1 s, then fills over 2 s', () => {
  const b = fresh(); run(b, true, 0.95); assert.equal(b.boost, 0); run(b, true, 1.05); near(b.boost, 0.5); run(b, true, 1.1); assert.equal(b.boost, 1);
});
test('a short wobble is forgiven, a longer gap restarts the wait', () => {
  let b = run(fresh(), true, 0.9); run(b, false, 0.2); run(b, true, 0.6); near(b.boost, 0.25);
  b = run(fresh(), true, 0.9); run(b, false, 0.4); run(b, true, 0.9); assert.equal(b.boost, 0);
});
test('fades over 2 s, and climbs again at once if the edge is regained', () => {
  const b = run(fresh(), true, 4); run(b, false, 1.25); near(b.boost, 0.5); run(b, true, 0.5); near(b.boost, 0.75); run(b, false, 3); assert.equal(b.boost, 0);
});
test('riding the rim reaches 130% speed; a knockout resets it', () => {
  const e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1);
  p.x = 1588; p.y = 0; p.angle = Math.PI / 2; let step = 0;
  for (let i = 0; i < 240; i++) { e.steer(1, quantize(Math.atan2(p.y, p.x) + 1.3)); const [x, y] = [p.x, p.y]; e.step(); step = Math.hypot(p.x - x, p.y - y); }
  assert.ok(p.alive); assert.equal(p.boost, 1); near(step, 210 * 1.3 / 60); assert.ok(e.fullBoostSec[1] > 0.8);
  e.eliminate(p, 0); e.revive(1); assert.equal(p.boost, 0);
});
test('crossing the open middle never boosts', () => {
  const e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1);
  p.x = -900; p.y = 0; p.angle = 0; e.steer(1, 0);
  for (let i = 0; i < 300; i++) { e.step(); assert.equal(p.boost, 0); }
});
test('a second phone sees the boost, with other flags intact', () => {
  const make = () => new Engine({ mode: 'classic', seed: 10, humans: [human, { ...human, color: '#A8E6CF' }], bots: [] }), a = make(), b = make();
  Object.assign(a.entity(1), { boost: 1, trail: [{ x: 0, y: 0 }] });
  const host = new HostLink(a), guest = new GuestLink(b, 2); guest.receive(new DataView(host.snapshot()), 0);
  assert.equal(b.entity(1).boost, 1); assert.equal(b.entity(2).boost, 0);
  assert.ok(b.entity(1).alive && b.entity(2).alive); assert.equal(b.entity(1).trail.length, 1); assert.equal(b.entity(2).trail.length, 0);
});
