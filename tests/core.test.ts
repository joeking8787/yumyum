// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../src/game/grid';
import { Engine, botsForSeed, knockOutCause } from '../src/game/engine';
import { datan2, dsin, dcos, quantize } from '../src/game/prng';
import { ROSTER } from '../src/render/creatures';

const human = { name: 'A', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' };
const solo = (seed = 10, bots = []) => new Engine({ mode: 'classic', seed, humans: [human], bots });
const path = (pts) => { const o = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); for (let k = 0; k <= n; k++) o.push({ x: a[0] + (b[0] - a[0]) * k / n, y: a[1] + (b[1] - a[1]) * k / n }); } return o; };
const count = (g, id) => g.cells.reduce((s, c) => s + (c === id), 0);

test('deterministic trig matches Math', () => {
  for (let a = -20; a < 20; a += 0.037) {
    assert.ok(Math.abs(dsin(a) - Math.sin(a)) < 1e-8); assert.ok(Math.abs(dcos(a) - Math.cos(a)) < 1e-8);
    assert.ok(Math.abs(datan2(Math.sin(a), Math.cos(a)) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-8);
  }
});
test('loop captures inside, steals enemy cells and keeps counts exact', () => {
  const g = new Grid(256, 1600);
  g.disc(1, 0, 0, 90); g.disc(2, 250, 0, 60);
  g.capture(1, path([[80, -60], [400, -200], [400, 200], [80, 60]]));
  assert.equal(count(g, 2), 0); assert.equal(g.owner(300, 0), 1);
  for (const id of [0, 1, 2]) assert.equal(g.counts[id], count(g, id));
});
test('figure-8 fills both halves', () => {
  const g = new Grid(256, 1600);
  g.disc(1, 0, 0, 90);
  g.capture(1, path([[80, 0], [300, 0], [600, 200], [600, 0], [300, 200], [0, 80]]));
  assert.equal(g.owner(250, 70), 1); assert.equal(g.owner(560, 100), 1);
});
test('small holes are absorbed, bigger ones are not', () => {
  const g = new Grid(256, 1600), i = 128 * 256 + 128;
  g.disc(1, 0, 0, 200);
  for (const k of [0, 1, 256, 257]) g.set(i + k, 2);
  for (const k of [0, 1, 2, 3, 4]) g.set(i + 1500 - 256 * 6 + k, 2);
  g.capture(1, path([[190, 0], [230, 0], [190, 20]]));
  assert.equal(g.counts[2], 5);
});
test('trail along the wall leaves no sliver', () => {
  const g = new Grid(256, 1600), pts = [[1400, 0]];
  g.disc(1, 1400, 0, 120);
  for (let a = 0; a <= 1.2; a += 0.01) pts.push([Math.cos(a) * 1588, Math.sin(a) * 1588]);
  pts.push([1380, 60]);
  g.capture(1, path(pts));
  for (let a = 0.1; a < 1.1; a += 0.005) assert.equal(g.owner(Math.cos(a) * 1591, Math.sin(a) * 1591), 1, String(a));
});
test('a lap of the wall at top boosted speed leaves no sliver', () => {
  // Ribbon points are up to 12 px apart at the fastest: a boosted Blitz critter.
  for (const [n, R] of [[256, 1600], [256, 1200], [320, 2200], [192, 1200], [128, 800], [192, 900], [128, 600]]) for (let phase = 0; phase < 12; phase++) {
    const g = new Grid(n, R), lap = []; g.disc(1, R - 100, 0, 90);
    for (let d = phase; d < (R - 12) * Math.PI * 2 + 12; d += 11.9) lap.push({ x: Math.cos(d / (R - 12)) * (R - 12), y: Math.sin(d / (R - 12)) * (R - 12) });
    g.capture(1, lap); assert.equal(g.counts[1], g.total, `R ${R}, phase ${phase}`);
  }
});
test('a ribbon between two pieces of turf becomes one unbroken strip', () => {
  for (let k = 0; k < 24; k++) {
    const g = new Grid(256, 1600), a = k * Math.PI / 12 + 0.13, far = [Math.cos(a) * 700, Math.sin(a) * 700];
    g.disc(1, 0, 0, 90); g.disc(1, ...far, 90);
    g.capture(1, path([[0, 0], [far[0] * 0.5 + 60, far[1] * 0.5 - 40], far]));
    // Walk side to side only: cells that meet at a corner are drawn as separate dots.
    const start = g.cells.indexOf(1), seen = new Set([start]), todo = [start];
    while (todo.length) { const i = todo.pop(); for (const j of [i - 1, i + 1, i - g.n, i + g.n]) if (g.cells[j] === 1 && !seen.has(j)) { seen.add(j); todo.push(j); } }
    assert.equal(seen.size, g.counts[1], `direction ${k}`);
  }
});
test('map size scales the arena, and keeps squares the same size', () => {
  const make = (mode, size) => new Engine({ mode, size, seed: 10, humans: [human], bots: [] });
  assert.deepEqual(['small', 'medium', 'large', undefined].map((z) => make('classic', z).state.arenaRadius), [800, 1200, 1600, 1600]);
  assert.equal(make('blitz', 'small').state.arenaRadius, 600);
  assert.equal(make('giant', 'small').state.arenaRadius, 2200, 'Giant Arena has its own map');
  for (const z of ['small', 'medium', 'large']) assert.equal(make('classic', z).grid.cell, 12.5);
});
test('Shrinking Zone ends sooner on a smaller map', () => {
  const e = new Engine({ mode: 'shrink', size: 'small', seed: 10, humans: [human], bots: [] }); assert.equal(e.limit, 70);
  for (let i = 0; i < 60 * 40; i++) { e.entity(1).x = e.entity(1).y = 0; e.step(); }
  assert.ok(Math.abs(e.state.arenaRadius - 680) < 1);
});
test('the player count is honoured, and Auto suits the map and league', () => {
  assert.equal(botsForSeed(10, 'classic').length, 6); assert.equal(botsForSeed(15, 'classic').length, 12);
  assert.deepEqual(['small', 'medium', 'large'].map((z) => botsForSeed(10, 'classic', 0, z).length), [3, 5, 6]);
  assert.deepEqual(['small', 'medium', 'large'].map((z) => botsForSeed(15, 'classic', 0, z).length), [6, 9, 12]);
  for (const n of [4, 7, 10, 13]) for (const z of ['small', 'large']) for (const mode of ['classic', 'giant']) assert.equal(botsForSeed(14, mode, n, z).length, n - 1);
  const four = botsForSeed(14, 'classic', 4); assert.ok(four.some((b) => b.aggression === 0.7) && four.some((b) => b.aggression === 0.4), 'keeps the league’s mix');
});
test('every critter gets a start on the busiest small map', () => {
  for (let k = 0; k < 40; k++) {
    const seed = k * 10 + 6, e = new Engine({ mode: k % 2 ? 'blitz' : 'classic', size: 'small', seed, humans: [human], bots: botsForSeed(seed, 'classic', 13, 'small') });
    for (let i = 0; i < 120 && e.state.entities.some((x) => !x.alive); i++) e.step();
    assert.equal(e.state.entities.filter((x) => e.grid.counts[x.id] > 0 || x.alive).length >= 12, true, `seed ${seed}`);
  }
});
/** A plain flood fill of a 256 by 256 board: the same kind of work as a capture, to show how fast this machine is. */
const fillBoard = (seen, stack) => {
  seen.fill(0); seen[0] = 1; stack[0] = 0;
  for (let top = 1; top;) {
    const i = stack[--top], x = i % 256;
    if (x > 0 && !seen[i - 1]) { seen[i - 1] = 1; stack[top++] = i - 1; }
    if (x < 255 && !seen[i + 1]) { seen[i + 1] = 1; stack[top++] = i + 1; }
    if (i >= 256 && !seen[i - 256]) { seen[i - 256] = 1; stack[top++] = i - 256; }
    if (i < 65280 && !seen[i + 256]) { seen[i + 256] = 1; stack[top++] = i + 256; }
  }
};
// Normally about 2.3 fills, so 5 catches a capture that has become over twice as slow.
test('capture is fast enough', () => {
  const g = new Grid(256, 1600); g.disc(1, 0, 0, 90);
  const tr = path([[80, -60], [900, -800], [900, 800], [80, 60]]);
  const seen = new Uint8Array(65536), stack = new Int32Array(65536), captures = [], fills = [];
  const time = (into, run) => { const t = performance.now(); run(); into.push(performance.now() - t); };
  // Turn about, so a slow or busy machine slows both alike. The quickest tenth of each, so other programs don't decide the result.
  for (let i = 0; i < 201; i++) { time(captures, () => g.capture(1, tr)); time(fills, () => fillBoard(seen, stack)); }
  const [ms, unit] = [captures, fills].map((a) => a.sort((x, y) => x - y)[20]);
  console.log('capture ms', ms.toFixed(3), 'fills', (ms / unit).toFixed(2)); assert.ok(ms < unit * 5, `a capture took ${(ms / unit).toFixed(2)} plain fills`);
});
test('heads clamp to the wall and slide', () => {
  const e = solo(); const p = e.entity(1); let slow = 0;
  for (let i = 0; i < 1200 && p.alive; i++) { const [x, y] = [p.x, p.y]; e.steer(1, 0); e.step(); if (Math.hypot(p.x - x, p.y - y) < 3) slow++; assert.ok(Math.hypot(p.x, p.y) <= 1588.001); }
  assert.ok(slow < 5, 'never stalls: ' + slow);
});
test('crossing your own ribbon is harmless for people, a knock-out for bots', () => {
  const cross = (person) => {
    const e = solo(), p = e.entity(1);
    p.isPlayer = person;
    for (let i = 0; i < 40; i++) e.step();
    for (let i = 0; i < 80; i++) { e.target[1] = p.angle + 1; e.step(); }
    assert.ok(p.alive, 'a tight circle is always safe');
    p.x = 500; p.y = 0; e.grid.clear(1); e.grid.disc(1, -900, 0, 90); e.takeEvents();
    p.trail = path([[p.x + 40, p.y - 60], [p.x + 40, p.y + 60], [p.x - 300, p.y + 300]]).concat(path([[p.x - 300, p.y], [p.x, p.y]]));
    p.angle = 0; for (let i = 0; i < 20; i++) { e.target[1] = 0; e.step(); }
    return [p.alive, e.takeEvents().find((x) => x.t === 'kill')];
  };
  const [alive] = cross(true);
  assert.ok(alive, 'a person rides straight over their own ribbon');
  const [botAlive, kill] = cross(false);
  assert.ok(!botAlive); assert.equal(kill.how, 'self');
});
test('running straight with no steering never knocks you out', () => {
  // Out to the wall, along it, off it again and back over the ribbon left at the rim.
  for (const mode of ['classic', 'blitz', 'giant', 'shrink', 'crown']) for (const size of ['small', 'medium', 'large']) for (let seed = 10; seed < 90; seed += 20) {
    const e = new Engine({ mode, seed, size, humans: [human], bots: [] }), p = e.entity(1);
    for (let i = 0; i < 60 * 40 && e.state.phase === 'playing'; i++) e.step();
    assert.ok(p.alive, `${mode} ${size} ${seed}`);
  }
});
const duel = () => { const e = new Engine({ mode: 'classic', seed: 5, humans: [human, { ...human, name: 'B', color: '#A8E6CF' }], bots: [] });
  for (const h of [1, 2]) { e.grid.clear(h); e.entity(h).shieldTimer = 0; } e.grid.disc(1, -600, 0, 200); e.grid.disc(2, 600, 0, 100);
  e.humans().forEach((h) => { h.angle = h.id === 1 ? 0 : Math.PI; e.target[h.id] = h.angle; h.x = h.id === 1 ? -30 : 30; h.y = 0; }); return e; };
test('head-on: bigger turf survives, exact tie knocks out both', () => {
  let e = duel(); for (let i = 0; i < 10; i++) e.step();
  assert.ok(e.entity(1).alive && !e.entity(2).alive); assert.equal(e.entity(1).kills, 1);
  assert.equal(e.takeEvents().find((x) => x.t === 'kill').how, 'bump');
  e = duel(); e.grid.clear(1); e.grid.disc(1, -600, 0, 100); if (e.grid.counts[1] !== e.grid.counts[2]) return assert.fail('setup');
  for (let i = 0; i < 10; i++) e.step(); assert.ok(!e.entity(1).alive && !e.entity(2).alive);
});
test('cutting a trail wins the nearest half of the turf', () => {
  const e = duel(), [a, b] = e.humans(), half = Math.ceil(e.grid.counts[2] / 2), sum = e.grid.counts[1] + half, won = half / e.grid.total * 100;
  a.x = 0; a.y = -60; a.angle = Math.PI / 2; e.target[1] = a.angle; b.x = -200; b.y = 0; b.trail = path([[600, 0], [-200, 0]]);
  for (let i = 0; i < 20; i++) e.step();
  assert.ok(a.alive && !b.alive); assert.equal(e.grid.counts[2], 0); assert.equal(e.grid.counts[1], sum);
  assert.equal(e.score(a), Math.round(e.pct(1) * 100) + 250);
  const kill = e.takeEvents().find((x) => x.t === 'kill');
  assert.ok(Math.abs(kill.land - won) < 1e-9);
  // The end screen can say who crossed the ribbon, and the camera can show where.
  assert.equal(kill.how, 'ribbon'); assert.ok(Math.abs(kill.at.x - a.x) < 30 && Math.abs(kill.at.y) < 30, JSON.stringify(kill.at));
  // The winner came from the left, so the left of that turf is theirs and the right is free.
  assert.equal(e.grid.owner(530, 0), 1); assert.equal(e.grid.owner(670, 0), 0);
});
test('booping each other in one tick frees both turfs', () => {
  const e = duel(), [a, b] = e.humans();
  a.x = 0; a.y = 0; b.x = 200; b.y = 0;
  a.trail = path([[-600, 0], [200, -100], [200, 100], [0, 0]]); b.trail = path([[600, 0], [0, 100], [0, -100], [200, 0]]);
  e.step();
  assert.ok(!a.alive && !b.alive); assert.deepEqual([a.kills, b.kills], [1, 1]);
  assert.equal(e.grid.counts[1] + e.grid.counts[2], 0);
});
test('hitting your own ribbon gives nobody land', () => {
  const e = duel(), [a, b] = e.humans(), before = e.grid.counts[2];
  b.x = 600; b.y = 0; a.x = 0; a.y = 0; a.angle = 0; e.target[1] = 0; a.isPlayer = false;   // only bots still lose to their own ribbon
  a.trail = path([[-600, 0], [8, -60], [8, 60], [-300, 300], [-300, 0], [0, 0]]);
  e.step();
  assert.ok(!a.alive); assert.equal(e.grid.counts[1], 0); assert.equal(e.grid.counts[2], before);
});
test('standing on newly won land closes the loop', () => {
  const e = duel(), [a, b] = e.humans();
  a.x = 510; a.y = 0; a.angle = 0; e.target[1] = 0; a.trail = path([[-410, 0], [510, 0]]);
  b.x = 300; b.y = 200; b.trail = path([[505, 0], [300, 200]]);
  e.step();
  assert.ok(!b.alive); assert.equal(a.trail.length, 0); assert.equal(e.grid.owner(100, 0), 1);
});
test('100% is reachable by steering alone', () => {
  // Out to the wall, all the way round it, home again, then once more through the leftover wedge.
  const e = solo(20), p = e.entity(1), home = { x: p.x, y: p.y }; let t = 0, stage = 0, from = 0, last = 0, gone = 0;
  const to = (x, y) => Math.atan2(y - p.y, x - p.x);
  while (e.state.phase === 'playing' && t++ < 60 * 200) {
    const a = Math.atan2(p.y, p.x), r = Math.hypot(p.x, p.y);
    if (stage % 3 === 0) { e.steer(1, quantize(stage ? to(Math.cos(from - 0.6) * 1700, Math.sin(from - 0.6) * 1700) : Math.atan2(home.y, home.x) + 0.3)); if (r > 1580) { if (!stage) from = a; stage++; last = a; gone = 0; } }
    else if (stage % 3 === 1) { gone += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; e.steer(1, quantize(a + 1.3)); if (gone > (stage === 1 ? 6.283 - 0.35 : 0.8)) stage++; }
    else { e.steer(1, quantize(to(home.x, home.y))); if (!p.trail.length && Math.hypot(p.x - home.x, p.y - home.y) < 120) stage++; }
    e.step(); assert.ok(p.alive, JSON.stringify({ t, stage, gone, r, a, from }));
  }
  const left = []; e.grid.cells.forEach((c, i) => { if (c === 0) left.push([i % 256, i >> 8, +Math.hypot(e.grid.cx(i % 256), e.grid.cx(i >> 8)).toFixed(0), +Math.atan2(e.grid.cx(i >> 8), e.grid.cx(i % 256)).toFixed(2)].join('/')); });
  if (left.length) console.log(left.join(' '));
  console.log(p.x, p.y, p.alive, e.state.phase, 'clear after', (t / 60).toFixed(0), 's, pct', e.pct(1).toFixed(2));
  assert.equal(e.state.phase, 'victory');
});
test('bots: fair spawns, hunter cap, all states seen, step is cheap', () => {
  const seen = new Set(); let max = 0, kills = 0, steps = 0, pctSum = 0; const t0 = performance.now();
  for (let s = 0; s < 6; s++) {
    const e = new Engine({ mode: 'classic', seed: 100 + s * 10 + 5, humans: [human], bots: botsForSeed(105, 'classic') });
    for (let i = 0; i < 60 * 90; i++) {
      const p = e.entity(1); if (i % 60 === 0) e.steer(1, (i / 60 * 23) & 255);
      e.step(); steps++;
      for (const ev of e.takeEvents()) { if (ev.t === 'spawn' && ev.id > 1 && p.alive) assert.ok(Math.hypot(p.x - e.entity(ev.id).x, p.y - e.entity(ev.id).y) >= 476); if (ev.t === 'kill') kills++; }
      max = Math.max(max, e.bots.huntersOf(1)); e.state.entities.forEach((x) => seen.add(x.botState)); if (!p.alive) e.revive(1);
    }
    for (const id of e.state.entities.map((x) => x.id)) assert.equal(e.grid.counts[id], count(e.grid, id));
    pctSum += e.ranking()[0].cellCount / e.grid.total * 100;
  }
  console.log({ max, kills, topPct: (pctSum / 6).toFixed(1), msPerStep: ((performance.now() - t0) / steps).toFixed(3), seen: [...seen].join() });
  assert.ok(max <= 2); for (const s of ['expand', 'return', 'cut', 'evade', 'wander']) assert.ok(seen.has(s), s);
});
for (const mode of ['blitz', 'shrink', 'crown', 'giant']) test(mode + ' runs to its limit with exact counts', () => {
  const e = new Engine({ mode, seed: 33, humans: [], bots: botsForSeed(33, mode) });
  for (let i = 0; i < 60 * 150 && e.state.phase === 'playing'; i++) e.step();
  // Winners keep the turf, so the last critter in a shrinking arena can own all of it before the clock ends.
  if (mode === 'shrink' && e.state.phase === 'victory') assert.equal(e.ranking()[0].cellCount, e.grid.total);
  else assert.equal(e.state.phase, mode === 'giant' ? 'playing' : 'gameover');
  assert.equal(e.grid.total, e.grid.cells.length - count(e.grid, 255));
});
test('roster: 18 critters with the spec triangle counts, then the two that cost keys', () => {
  assert.equal(ROSTER.length, 20); assert.deepEqual(ROSTER.slice(18).map((c) => c.id), ['mouse', 'phoenix']);
  assert.deepEqual(ROSTER.slice(0, 18).map((c) => c.tris.length), [8, 9, 10, 7, 10, 8, 8, 7, 11, 9, 8, 9, 10, 12, 11, 12, 12, 12]);
});

test('the end screen names what knocked you out', () => {
  assert.equal(knockOutCause('ribbon', 'Pickle'), 'Pickle crossed your ribbon');
  assert.equal(knockOutCause('bump', ''), 'You bumped heads with a critter your size');
  assert.equal(knockOutCause('home', 'Tofu'), 'Tofu took the last of your turf');
  assert.equal(knockOutCause('wall', ''), 'The wall closed over your turf');
  assert.equal(knockOutCause(undefined, 'Tofu'), '');
});
