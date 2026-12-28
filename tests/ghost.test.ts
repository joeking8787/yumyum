// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatch, xpToNext } from '../src/meta/progression';
import { rollover, questsFor } from '../src/meta/quests';
import { buy, checkUnlocks } from '../src/meta/unlocks';
import { defaultSave, loadSave, migrateSave, writeSave, SAVE_KEY } from '../src/storage/save';
import { crc32, Recorder, GhostPlayer, decodeChallenge, encodeChallenge, isOldChallenge, toBase64Url } from '../src/ghosts/replay';
import { faceFor } from '../src/meta/faces';
import { Engine, botsForSeed, makeSeed } from '../src/game/engine';
import { decodeMatrix, encodeQr, scanQr } from '../src/net/qr';

function play(mode, seed, secs) {
  const e = new Engine({ mode, seed, humans: [{ name: 'Bunny', creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' }], bots: botsForSeed(seed, mode) }), rec = new Recorder();
  let pct = 0, a = 40;
  while (e.tick < secs * 60 && e.state.phase === 'playing') {
    if (e.tick % 6 === 0) { const p = e.entity(1); if (p.trail.length > 25) { const o = e.grid.nearest(1, p.x, p.y, 90); if (o) a = Math.round(Math.atan2(o.y - p.y, o.x - p.x) / 6.28318 * 256) & 255; } else a = (a + 3) & 255; e.steer(1, a); rec.push(a); }
    e.step(); pct = e.pct(1); const k = e.takeEvents().find((x) => x.t === 'kill' && x.id === 1); if (k) { pct = k.pct; break; }
  }
  return { e, pct, rec, code: encodeChallenge({ seed, mode, name: 'Bunny', face: '0114612', creatureId: 'bunny', pct, kills: e.entity(1).kills, durMs: e.tick / 60 * 1000, bytes: toBase64Url(rec.bytes()) }) };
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
  for (const bad of ['', 'hi', c.slice(0, -3), c.replace('.bunny.', '.panda.'), c.replace('YUM.4', 'YUM.3'), c.slice(0, 80) + (c[80] === 'A' ? 'B' : 'A') + c.slice(81)]) assert.equal(decodeChallenge(bad), null);
  assert.equal(decodeChallenge(encodeChallenge({ seed: 1, mode: 'classic', name: 'A', face: '0000000', creatureId: 'cat', pct: 1, kills: 0, durMs: 9, bytes: toBase64Url(new Uint8Array(4097)) })), null);
  assert.equal(decodeChallenge(encodeChallenge({ seed: 1, mode: '__proto__', name: 'A', face: '0000000', creatureId: 'cat', pct: 1, kills: 0, durMs: 9, bytes: 'AAAA' })), null);
});
test('old codes are recognised, not raced', () => {
  for (const v of ['YUM.1', 'YUM.2']) { const old = v + long.code.slice(5); assert.ok(isOldChallenge(' ' + old)); assert.equal(decodeChallenge(old), null); }
  assert.ok(!isOldChallenge(long.code)); assert.ok(!isOldChallenge('hi'));
});

const run = { seed: 5, mode: 'classic', creatureId: 'unicorn', pct: 12.34, kills: 2, durMs: 9000, bytes: 'AAAA' };
const sign = (b) => `YUM.${b}.${crc32(b).toString(36)}`;
test('codes carry any name and its face', () => {
  for (const name of ['Zoë', 'さくら', 'Starlight Unicorn', '<b>🐸</b>', 'a.b_c-d']) {
    const text = encodeChallenge({ ...run, name, face: '4855777' }), g = decodeChallenge(text);
    assert.match(text, /^YUM\.4\.[\w.-]+$/); assert.equal(g.name, name); assert.equal(g.face, '4855777'); assert.equal(g.pct, 12.34);
    assert.equal(new GhostPlayer(g).engine.entity(1).face, '4855777');
  }
});
test('codes from before faces still race', () => {
  const g = decodeChallenge(sign('3.5.classic.Sea_Turtle.turtle.1234.2.9000.AAAA'));
  assert.equal(g.name, 'Sea Turtle'); assert.equal(g.face, faceFor('Sea Turtle'));
  const again = decodeChallenge(encodeChallenge(g)); assert.equal(again.name, 'Sea Turtle'); assert.equal(again.face, g.face);
});
test('codes with a bad name or face are refused', () => {
  const b = (name, face) => sign(`4.5.classic.${name}.cat.1234.2.9000.AAAA.${face}`), ok = Buffer.from('Joe').toString('base64url');
  assert.ok(decodeChallenge(b(ok, '0114612')));
  for (const [n, f] of [[ok, '9999999'], [ok, ''], [ok, '01146120'], ['', '0114612'], ['_w', '0114612'], ['!!', '0114612'], [Buffer.from('  ').toString('base64url'), '0114612'], [Buffer.from('x'.repeat(21)).toString('base64url'), '0114612']]) assert.equal(decodeChallenge(b(n, f)), null, `${n} ${f}`);
});
