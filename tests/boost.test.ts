// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepBoost } from '../src/game/boost';
import { Engine } from '../src/game/engine';
import { Prng, quantize } from '../src/game/prng';
import { GuestLink, HostLink } from '../src/net/webrtcQr';

const human = { name: 'A', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' };
const run = (b, edge, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) stepBoost(b, edge, 1 / 60); return b; };
const fresh = () => ({ boost: 0, edgeSec: 0, offSec: 0 });
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} vs ${b}`);

test('waits 0.4 s, then fills over 1.2 s', () => {
  const b = fresh(); run(b, true, 0.35); assert.equal(b.boost, 0); run(b, true, 0.65); near(b.boost, 0.5); run(b, true, 0.65); assert.equal(b.boost, 1);
});
test('a wobble is forgiven, a longer gap restarts the wait', () => {
  let b = run(fresh(), true, 0.3); run(b, false, 0.4); run(b, true, 0.4); near(b.boost, 0.25);
  b = run(fresh(), true, 0.3); run(b, false, 0.7); run(b, true, 0.3); assert.equal(b.boost, 0);
});
test('fades over 2 s, and climbs again at once if the edge is regained', () => {
  const b = run(fresh(), true, 3); run(b, false, 1.5); near(b.boost, 0.5); run(b, true, 0.3); near(b.boost, 0.75); run(b, false, 3); assert.equal(b.boost, 0);
});
test('an unsteady rider near the edge still reaches full boost', () => {
  let full = 0;
  for (let k = 0; k < 100; k++) {
    const r = new Prng(k + 1), e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1), gap = r.range(20, 60); let best = 0;
    p.x = 1550; p.y = 0; p.angle = Math.PI / 2;
    for (let i = 0; i < 240; i++) {
      // Re-aims four times a second, up to 0.4 rad out, trying to stay `gap` px off the wall.
      if (i % 15 === 0) e.steer(1, quantize(Math.atan2(p.y, p.x) + Math.PI / 2 - Math.max(-0.6, Math.min(0.6, (1600 - Math.hypot(p.x, p.y) - gap) * 0.012)) + r.range(-0.4, 0.4)));
      e.step(); best = Math.max(best, p.boost);
    }
    if (best === 1) full++;
  }
  assert.ok(full >= 97, `${full} of 100`);
});
test('the match announces a boost once per ride', () => {
  const e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1); let n = 0;
  p.x = 1588; p.y = 0; p.angle = Math.PI / 2;
  for (let i = 0; i < 240; i++) { e.steer(1, quantize(Math.atan2(p.y, p.x) + 1.3)); e.step(); n += e.takeEvents().filter((x) => x.t === 'boost' && x.id === 1).length; }
  assert.equal(n, 1);
});
test('riding the rim reaches 140% speed; a knockout resets it', () => {
  const e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1);
  p.x = 1588; p.y = 0; p.angle = Math.PI / 2; let step = 0;
  for (let i = 0; i < 240; i++) { e.steer(1, quantize(Math.atan2(p.y, p.x) + 1.3)); const [x, y] = [p.x, p.y]; e.step(); step = Math.hypot(p.x - x, p.y - y); }
  assert.ok(p.alive); assert.equal(p.boost, 1); near(step, 210 * 1.4 / 60); assert.ok(e.fullBoostSec[1] > 0.8);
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
  b.takeEvents(); a.entity(2).boost = 0.5; guest.receive(new DataView(host.snapshot()), 0.04); guest.receive(new DataView(host.snapshot()), 0.08);
  assert.deepEqual(b.takeEvents().filter((x) => x.t === 'boost').map((x) => x.id), [2]); a.entity(2).boost = 0; guest.receive(new DataView(host.snapshot()), 0.12);
  assert.ok(b.entity(1).alive && b.entity(2).alive); assert.equal(b.entity(1).trail.length, 1); assert.equal(b.entity(2).trail.length, 0);
});
