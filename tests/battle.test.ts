// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, MODES, botsForSeed, knockOutNote } from '../src/game/engine';
import { CONFIG } from '../src/game/config';
import { decodeChallenge, encodeChallenge } from '../src/ghosts/replay';
import { Controls } from '../src/input/controls';
import { defaultSave } from '../src/storage/save';
import { checkUnlocks } from '../src/meta/unlocks';
import { battleTitle, menuScreen } from '../src/render/screens';

const human = { name: 'A', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' };

/** Every critter's exact place, speed and turf, folded into one number. */
function fingerprint(mode, size, seed) {
  const e = new Engine({ mode, size, seed, humans: [human], humanRespawn: true, bots: botsForSeed(seed, mode, 0, size) }), v = new Float64Array(1), b = new Uint32Array(v.buffer);
  let h = 2166136261;
  const mix = (n) => { v[0] = n; h = Math.imul(h ^ b[0], 16777619); h = Math.imul(h ^ b[1], 16777619); };
  for (let i = 0; i < 60 * 55 && e.state.phase === 'playing'; i++) {
    if (i % 90 === 0) e.steer(1, (i * 7) & 255);
    e.step();
    if (i % 30 === 0) for (const x of e.state.entities) { mix(x.x); mix(x.y); mix(x.angle); mix(x.boost); mix(x.kills); mix(e.grid.counts[x.id]); }
  }
  return (h >>> 0).toString(36);
}
// Taken from the engine as it was before Battle. Old ghost codes only replay while these hold.
const BEFORE = {
  'blitz large': 'pesnby', 'blitz medium': '1ufgrrl', 'blitz small': '13rlfhl',
  'classic large': '1e1limi', 'classic medium': '14rgkbp', 'classic small': 'oqto47',
  'crown large': '1cxx807', 'crown medium': '1s7tj59', 'crown small': 'oqto47',
  'giant large': 'mfh2ym', 'giant medium': '15cwade', 'giant small': '1dfwwz1',
  'shrink large': 'kg4pwx', 'shrink medium': '12qiien', 'shrink small': 'yj88wi',
};
test('the other modes play exactly as they did before Battle', () => {
  const now = {};
  for (const mode of ['classic', 'blitz', 'giant', 'shrink', 'crown']) for (const [size, seed] of [['small', 40], ['medium', 73], ['large', 126]]) now[`${mode} ${size}`] = fingerprint(mode, size, seed);
  assert.deepEqual(now, BEFORE);
});

const line = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6); return Array.from({ length: n + 1 }, (_, k) => ({ x: x0 + (x1 - x0) * k / n, y: y0 + (y1 - y0) * k / n })); };
const COLORS = ['#FFC4A3', '#A8E6CF', '#9CD6FF', '#D4BBF9'];
/** Battle with people only, so nothing moves unless a test says so. Homes sit far apart, each 100 px wide or more. */
function field(n = 2, opts = {}) {
  const e = new Engine({ mode: 'battle', seed: 11, humans: COLORS.slice(0, n).map((color, i) => ({ ...human, name: 'ABCD'[i], color })), bots: [], humanRespawn: true, ...opts });
  for (const x of e.state.entities) e.grid.clear(x.id);
  const homes = [[-900, 0], [900, 0], [0, -900], [0, 900]];
  e.state.entities.forEach((x, i) => { e.grid.disc(x.id, ...homes[i], 200 - i * 20); [x.x, x.y] = homes[i]; x.angle = e.target[x.id] = 0; x.shieldTimer = 0; });
  e.takeEvents();
  return e;
}
const put = (e, id, x, y, angle = 0) => { const p = e.entity(id); p.x = x; p.y = y; p.angle = e.target[id] = angle; p.trail = []; return p; };
/** Moves the clock without playing the ticks in between. */
const jump = (e, sec) => { e.tick = Math.round(sec * 60); };
const steps = (e, n) => { const out = []; for (let i = 0; i < n; i++) { e.step(); out.push(...e.takeEvents()); } return out; };
const bots = (seed, size = 'large') => new Engine({ mode: 'battle', size, seed, humans: [], bots: botsForSeed(seed, 'battle', 5, size) });

test('Battle is a 90 second match that opens at Slate League', () => {
  assert.equal(MODES.battle.limit, 90); assert.equal(MODES.battle.league, 'slate');
  const s = defaultSave(); checkUnlocks(s); assert.ok(!s.unlocks.modes.includes('battle'));
  s.progression.league = 'slate'; checkUnlocks(s); assert.ok(s.unlocks.modes.includes('battle'));
});
test('the menu fixes Battle at four players', () => {
  const s = defaultSave(); s.unlocks.modes.push('battle'); s.settings.players = 13;
  const chip = (mode) => menuScreen(s, mode, false).match(/<button class="chip"[^>]*>Players<small>[^<]*/)[0];
  assert.match(chip('battle'), /disabled.*<small>4$/); assert.match(chip('classic'), /data-act="setup-next".*<small>13$/);
});

test('parcels keep to the schedule and are the same for the same seed', () => {
  const run = (seed) => {
    const e = bots(seed), seen = [];
    let most = 0;
    while (e.state.phase === 'playing') { e.step(); for (const v of e.takeEvents()) if (v.t === 'parcel') seen.push([+e.state.elapsedSec.toFixed(2), v.x, v.y, v.kind]); most = Math.max(most, e.power.parcels.length); }
    return { seen, most };
  };
  const kinds = new Set();
  for (let seed = 1; seed < 60; seed += 7) {
    const { seen, most } = run(seed);
    assert.deepEqual(run(seed).seen, seen); assert.ok(most <= 3); assert.equal(seen[0][0], 8); assert.ok(seen.length >= 4);
    for (const [, , , k] of seen) kinds.add(k);
    seen.slice(1).forEach(([t], i) => assert.ok(t - seen[i][0] >= 6, `gap ${t - seen[i][0]}`));
  }
  assert.deepEqual([...kinds].sort(), ['bubble', 'jam', 'zoom']);
});
test('no more than three parcels lie on the map', () => {
  const e = field(1); let drops = 0;
  // Nobody is let near one, so they pile up.
  for (let i = 0; i < 60 * 70; i++) { put(e, 1, -900, 0); e.step(); drops += e.takeEvents().filter((v) => v.t === 'parcel').length; }
  assert.equal(e.power.parcels.length, 3); assert.equal(drops, 3);
});
test('parcels land clear of the wall and of every critter', () => {
  for (let seed = 1; seed < 80; seed += 3) for (const size of ['small', 'large']) {
    const e = bots(seed, size);
    while (e.state.phase === 'playing') { e.step(); for (const v of e.takeEvents()) if (v.t === 'parcel') {
      assert.ok(Math.hypot(v.x, v.y) <= e.state.arenaRadius - 3 * e.grid.cell + 1e-6);
      for (const x of e.state.entities) if (x.alive) assert.ok(Math.hypot(x.x - v.x, x.y - v.y) >= 120);
    } }
  }
});
test('in the Final Lap parcels avoid the leader', () => {
  let late = 0;
  for (let seed = 1; seed < 80; seed += 3) {
    const e = bots(seed, 'medium');
    while (e.state.phase === 'playing') { e.step(); for (const v of e.takeEvents()) if (v.t === 'parcel' && e.state.elapsedSec >= 60) {
      const top = e.ranking()[0]; late++;
      assert.notEqual(e.grid.owner(v.x, v.y), top.id); assert.ok(Math.hypot(top.x - v.x, top.y - v.y) >= 260 * 0.75);
    } }
  }
  assert.ok(late > 20);
});
test('driving within 28 px picks a parcel up, and only one is carried', () => {
  const e = field(1), p = put(e, 1, 0, 0);
  e.power.parcels = [{ x: 0, y: 32, kind: 'jam' }];
  assert.ok(!steps(e, 1).some((v) => v.t === 'pickup'), '32 px away is too far'); assert.equal(p.held, null);
  put(e, 1, 0, 0); e.power.parcels = [{ x: 0, y: 26, kind: 'jam' }];
  assert.deepEqual(steps(e, 1).find((v) => v.t === 'pickup'), { t: 'pickup', id: 1, kind: 'jam' }); assert.equal(p.held, 'jam'); assert.equal(e.power.parcels.length, 0);
  put(e, 1, 0, 0); e.power.parcels = [{ x: 4, y: 0, kind: 'zoom' }];
  steps(e, 1); assert.equal(p.held, 'jam'); assert.equal(e.power.parcels.length, 1);
});
test('a press waits for the next steering sample, and does nothing with an empty slot', () => {
  const e = field(1), p = e.entity(1);
  e.use(1); steps(e, 7); p.held = 'zoom'; steps(e, 6); assert.equal(p.held, 'zoom', 'an empty press is forgotten');
  while (e.tick % 6 !== 2) steps(e, 1);
  e.use(1);
  const at = []; for (let i = 0; i < 12; i++) { const t = e.tick; e.step(); if (e.takeEvents().some((v) => v.t === 'use')) at.push(t); }
  assert.equal(at.length, 1); assert.equal(at[0] % 6, 0); assert.equal(p.held, null);
});

/** B rides across the middle of A's ribbon. */
const crossing = () => {
  const e = field(), a = put(e, 1, 200, 0), b = put(e, 2, 0, -30, Math.PI / 2);
  a.trail = line(-900, 0, 200, 0);
  return { e, a, b };
};
test('Bubble stops a ribbon being crossed, for three seconds', () => {
  let { e, a } = crossing(); steps(e, 30); assert.ok(!a.alive, 'without one the ribbon is cut');
  ({ e, a } = crossing()); a.held = 'bubble'; e.use(1); steps(e, 30); assert.ok(a.alive);
  assert.ok(a.bubbleSec > 2.4 && a.bubbleSec <= 3); steps(e, 160); assert.equal(a.bubbleSec, 0);
});
test('Bubble cannot lose a head bump, and can still win one', () => {
  const meet = (id) => { const e = field(), a = put(e, 1, -30, 0), b = put(e, 2, 30, 0, Math.PI); if (id) e.entity(id).bubbleSec = 3; steps(e, 10); return [a.alive, b.alive]; };
  assert.deepEqual(meet(0), [true, false]); assert.deepEqual(meet(2), [true, true]); assert.deepEqual(meet(1), [true, false]);
});
test('a critter in a Bubble can still cross someone else’s ribbon', () => {
  const { e, a, b } = crossing(); b.bubbleSec = 3; steps(e, 30); assert.ok(!a.alive && b.alive);
});
test('Zoomy Snack is 45% faster, and tops out at 1.8 times with edge boost', () => {
  const e = field(1), p = e.entity(1), base = e.speedOf(p);
  p.zoomSec = 1; assert.ok(Math.abs(e.speedOf(p) / base - 1.45) < 1e-9);
  p.boost = 1; assert.ok(Math.abs(e.speedOf(p) / base - 1.8) < 1e-9);
  p.boost = 0; p.zoomSec = 0; p.held = 'zoom'; e.use(1);
  steps(e, 6); assert.ok(p.zoomSec > 3.3); steps(e, 210); assert.equal(p.zoomSec, 0);
});
test('Jam Splat drops three blobs behind, 40 px apart, for eight seconds', () => {
  const e = field(1), p = put(e, 1, 0, 0); p.held = 'jam'; e.use(1); steps(e, 1);
  assert.equal(e.power.jams.length, 3);
  const xs = e.power.jams.map((j) => j.x); xs.forEach((x, i) => assert.ok(Math.abs(xs[0] - x - i * 40) < 1e-6 && x < p.x));
  for (let i = 0; i < 60 * 7.9; i++) { put(e, 1, -900, 0); e.step(); } assert.equal(e.power.jams.length, 3);
  steps(e, 12); assert.equal(e.power.jams.length, 0);
});
test('jam freezes a rival’s steering then slows it, and spares whoever dropped it', () => {
  const e = field(), b = put(e, 2, 0, 300), base = e.speedOf(b);
  e.power.jams = [{ x: 10, y: 300, by: 1, left: 8 }, { x: 10, y: -300, by: 1, left: 8 }];
  steps(e, 1); assert.ok(Math.abs(e.speedOf(b) / base - 0.7) < 1e-9);
  e.target[2] = 2; const was = b.angle; steps(e, 28); assert.equal(b.angle, was, 'steering is frozen'); steps(e, 10); assert.notEqual(b.angle, was);
  steps(e, 60); assert.equal(e.speedOf(b), base);
  const a = put(e, 1, 0, -300); steps(e, 3); assert.equal(a.jamSlowSec, 0);
});

test('nobody is knocked out by their own ribbon in Battle, bots included', () => {
  for (const mode of ['battle', 'classic']) {
    const e = new Engine({ mode, seed: 5, humans: [human], bots: [] }), p = e.entity(1);
    p.isPlayer = false; p.shieldTimer = 0; e.grid.clear(1); e.grid.disc(1, -900, 0, 90); put(e, 1, 0, 0);
    p.trail = [...line(-600, 0, 8, -60), ...line(8, -60, 8, 60), ...line(8, 60, -300, 300), ...line(-300, 300, 0, 0)];
    e.step(); assert.equal(p.alive, mode === 'battle', mode);
  }
});
test('a knocked-out critter loses its powerup and is back after three seconds', () => {
  const { e, a } = crossing(); a.held = 'jam'; a.zoomSec = 2;
  steps(e, 30); assert.ok(!a.alive); assert.equal(a.held, null);
  steps(e, 140); assert.ok(!a.alive); steps(e, 40); assert.ok(a.alive); assert.equal(a.zoomSec, 0); assert.equal(a.held, null);
});
test('Final Lap and Sudden Death are announced once, at 0:30 and 0:15', () => {
  const e = field(), at = [];
  while (e.state.phase === 'playing') { put(e, 1, -900, 0); put(e, 2, 900, 0); e.step(); for (const v of e.takeEvents()) if (v.t === 'finalLap' || v.t === 'suddenDeath') at.push([v.t, Math.round(e.state.elapsedSec * 60)]); }
  assert.deepEqual(at, [['finalLap', 3600], ['suddenDeath', 4500]]); assert.equal(e.tick, 5400);
});
test('nobody returns in Sudden Death, even if they were due back', () => {
  const e = field(3); jump(e, 74); steps(e, 1);
  put(e, 1, 200, 0).trail = line(-900, 0, 200, 0); put(e, 2, 0, -30, Math.PI / 2); put(e, 3, 0, -900);
  let spawned = false; for (let i = 0; i < 60 * 8; i++) { put(e, 3, 0, -900); if (i > 30) put(e, 2, 900, 0); e.step(); spawned ||= e.takeEvents().some((v) => v.t === 'spawn'); }
  assert.ok(!e.entity(1).alive && !spawned); assert.equal(e.state.phase, 'playing');
});
test('the last one standing in Sudden Death wins at once', () => {
  const { e, a } = crossing(); jump(e, 80); const seen = steps(e, 40);
  assert.ok(!a.alive); assert.equal(e.state.phase, 'gameover'); assert.deepEqual(seen.find((v) => v.t === 'timeup'), { t: 'timeup', last: 2 }); assert.equal(e.ranking()[0].id, 2);
});
test('being alone before Sudden Death is not a win yet', () => {
  const { e, a } = crossing(); steps(e, 40); assert.ok(!a.alive); assert.equal(e.state.phase, 'playing');
});
test('places go by turf, then boops, then the lower id', () => {
  const e = field(4);
  for (const x of e.state.entities) { e.grid.clear(x.id); }
  e.grid.disc(4, 0, 900, 250); e.grid.disc(1, -900, 0, 100); e.grid.disc(2, 900, 0, 100); e.grid.disc(3, 0, -900, 100);
  assert.equal(e.grid.counts[1], e.grid.counts[2]); assert.equal(e.grid.counts[2], e.grid.counts[3]);
  e.entity(3).kills = 1;
  assert.deepEqual(e.ranking().map((x) => x.id), [4, 3, 1, 2]);
});
test('the last knock-out of each critter is kept for the results', () => {
  const { e } = crossing(); steps(e, 30); assert.deepEqual(e.lastOut[1], { by: 2, how: 'ribbon' }); assert.equal(e.lastOut[2], undefined);
  assert.equal(knockOutNote('ribbon', 'Tofu'), 'Tofu crossed the ribbon'); assert.equal(knockOutNote('bump', ''), 'Bumped heads'); assert.equal(knockOutNote('home', 'Tofu'), 'Tofu took the last turf'); assert.equal(knockOutNote(undefined, ''), 'Never knocked out');
});
test('the results title says how it ended', () => {
  assert.equal(battleTitle(1, false, false), 'First place!'); assert.equal(battleTitle(1, false, true), 'Last one standing!'); assert.equal(battleTitle(1, true, false), 'You claimed it all!'); assert.equal(battleTitle(3, false, true), 'Third place');
});

test('bots collect parcels and fire all three powerups', () => {
  const got = new Set(), used = new Set();
  for (let seed = 1; seed < 80; seed += 3) { const e = bots(seed, 'medium'); while (e.state.phase === 'playing') { e.step(); for (const v of e.takeEvents()) { if (v.t === 'pickup') got.add(v.kind); if (v.t === 'use') used.add(v.kind); } } }
  assert.equal(got.size, 3); assert.equal(used.size, 3);
});
test('other modes have no powerups', () => {
  const e = new Engine({ mode: 'classic', seed: 5, humans: [human], bots: [] }), p = e.entity(1); assert.equal(e.power, null); p.held = 'zoom'; e.use(1); steps(e, 12); assert.equal(p.zoomSec, 0);
});
test('a ghost code naming Battle is refused', () => {
  const g = { seed: 11, size: 'large', players: 4, name: 'A', face: '00000', creatureId: 'cat', pct: 1, kills: 0, durMs: 900, bytes: 'AAAA' };
  assert.ok(decodeChallenge(encodeChallenge({ ...g, mode: 'blitz' }))); assert.equal(decodeChallenge(encodeChallenge({ ...g, mode: 'battle' })), null);
});
test('Space and E press Use, but not while typing, on a button, held down, or in another mode', () => {
  const on = {}, was = globalThis.window; globalThis.window = { addEventListener: (t, f) => { on[t] = f; } };
  try {
    const c = new Controls({ addEventListener() {} }), press = (code, tagName = 'BODY', repeat = false) => { on.keydown({ code, repeat, target: { tagName }, preventDefault() {} }); return c.takeUse(); };
    assert.equal(press('Space'), false, 'off outside Battle'); c.useOn = true;
    assert.equal(press('Space'), true); assert.equal(press('KeyE'), true); assert.equal(c.takeUse(), false, 'one press fires once');
    assert.equal(press('Space', 'BUTTON'), false); assert.equal(press('KeyE', 'INPUT'), false); assert.equal(press('Space', 'BODY', true), false); assert.equal(press('KeyQ'), false);
    c.pressUse(); c.reset(); assert.equal(c.takeUse(), false);
  } finally { globalThis.window = was; }
});
