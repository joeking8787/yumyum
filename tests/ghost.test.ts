// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatch, xpToNext } from '../src/meta/progression';
import { rollover, questsFor } from '../src/meta/quests';
import { buy, checkUnlocks } from '../src/meta/unlocks';
import { defaultSave, loadSave, migrateSave, writeSave, SAVE_KEY } from '../src/storage/save';
import { Recorder, GhostPlayer, decodeChallenge, encodeChallenge, isOldChallenge, toBase64Url } from '../src/ghosts/replay';
import { Engine, botsForSeed, makeSeed } from '../src/game/engine';
import { decodeMatrix, encodeQr, scanQr } from '../src/net/qr';

function play(mode, seed, secs) {
  const e = new Engine({ mode, seed, humans: [{ name: 'Bunny', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' }], bots: botsForSeed(seed, mode) }), rec = new Recorder();
  let pct = 0, a = 40;
  while (e.tick < secs * 60 && e.state.phase === 'playing') {
    if (e.tick % 6 === 0) { const p = e.entity(1); if (p.trail.length > 25) { const o = e.grid.nearest(1, p.x, p.y, 90); if (o) a = Math.round(Math.atan2(o.y - p.y, o.x - p.x) / 6.28318 * 256) & 255; } else a = (a + 3) & 255; e.steer(1, a); rec.push(a); }
    e.step(); pct = e.pct(1); const k = e.takeEvents().find((x) => x.t === 'kill' && x.id === 1); if (k) { pct = k.pct; break; }
  }
  return { e, pct, rec, code: encodeChallenge({ v: 4, size: 'large', players: 0, seed, mode, name: 'Bunny', creatureId: 'bunny', pct, kills: e.entity(1).kills, durMs: e.tick / 60 * 1000, bytes: toBase64Url(rec.bytes()) }) };
}
let long;
test('ghost replays match to within 0.2%', () => {
  for (let i = 1; i < 22; i++) {
    const seed = makeSeed(i % 7, i / 23), r = play(i % 5 ? 'classic' : 'blitz', seed, 120), code = decodeChallenge(r.code), g = new GhostPlayer(code);
    if (!long || r.e.tick > long.e.tick) long = r;
    while (!g.done) g.step();
    assert.ok(Math.abs(g.finalPct - r.pct) < 0.2, `${g.finalPct} vs ${r.pct}`); assert.equal(g.engine.entity(1).kills, r.e.entity(1).kills); assert.equal(g.engine.tick, r.e.tick);
  }
  console.log('longest run', (long.e.tick / 60).toFixed(0), 's, code chars', long.code.length);
});
test('challenge codes reject tampering', () => {
  const c = long.code; assert.ok(decodeChallenge(' ' + c.slice(0, 40) + '\n' + c.slice(40)));
  for (const bad of ['', 'hi', c.slice(0, -3), c.replace('.bunny.', '.panda.'), c.replace('YUM.4', 'YUM.5'), c.slice(0, 80) + (c[80] === 'A' ? 'B' : 'A') + c.slice(81)]) assert.equal(decodeChallenge(bad), null);
  assert.equal(decodeChallenge(encodeChallenge({ v: 4, size: 'large', players: 0, seed: 1, mode: 'classic', name: 'A', creatureId: 'cat', pct: 1, kills: 0, durMs: 9, bytes: toBase64Url(new Uint8Array(4097)) })), null);
  assert.equal(decodeChallenge(encodeChallenge({ v: 4, size: 'large', players: 0, seed: 1, mode: '__proto__', name: 'A', creatureId: 'cat', pct: 1, kills: 0, durMs: 9, bytes: 'AAAA' })), null);
});
test('codes from before map sizes still replay exactly', () => {
  const c = decodeChallenge('YUM.3.8f.classic.Bunny.bunny.80.0.14900.8QMUJTdIWWp7jJytvc3e7v0NHCw7SllndoSToa-9y9jm9AEPHSo4RlNfaXJ6gIWJjZCSlJaYtLe6vsPJ0Njh7PgGFic4SVtsfY-gscLT5PUFFiY3R1dmdoWVpLPC0N_t-wkXJTNBT1xqeIWToa-8x9Ha4efs8PP2-Pr8_gADBgoPFRwkLThFU2N0hZeoucvc7f4PIDE.5f6otz');
  assert.equal(c.size, 'large'); assert.equal(c.players, 0);
  const g = new GhostPlayer(c); while (!g.done) g.step(); assert.ok(Math.abs(g.finalPct - c.pct) < 0.006, `${g.finalPct} vs ${c.pct}`);
});
test('a ghost remembers its map and players', () => {
  const c = decodeChallenge(encodeChallenge({ v: 4, seed: 13, mode: 'classic', size: 'small', players: 10, name: 'A', creatureId: 'cat', pct: 1, kills: 0, durMs: 900, bytes: 'AAAA' }));
  const e = new GhostPlayer(c).engine; assert.equal(e.state.arenaRadius, 800); assert.equal(e.state.entities.length, 10);
  for (const bad of [{ size: 'huge' }, { players: 14 }, { players: 1 }, { players: 2.5 }]) assert.equal(decodeChallenge(encodeChallenge({ ...c, ...bad })), null);
});
test('old codes are recognised, not raced', () => {
  for (const v of ['YUM.1', 'YUM.2']) { const old = v + long.code.slice(5); assert.ok(isOldChallenge(' ' + old)); assert.equal(decodeChallenge(old), null); }
  assert.ok(!isOldChallenge(long.code)); assert.ok(!isOldChallenge('hi'));
});
