// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACE_COUNTS, apart, cleanFace, cleanName, ensureFaces, faceFor, randomFace, withPart } from '../src/meta/faces';
import { defaultSave, migrateSave } from '../src/storage/save';
import { versusTitle } from '../src/render/screens';
import { Engine, botsForSeed } from '../src/game/engine';

const valid = (f) => /^\d{7}$/.test(f) && [...f].every((d, i) => +d < FACE_COUNTS[i]);
test('names are tidied', () => {
  assert.equal(cleanName('  Zoë   B '), 'Zoë B'); assert.equal(cleanName('Zoe\u0308'), 'Zoë');
  assert.equal(cleanName('abcdefghijklm'), 'abcdefghijkl'); assert.equal(cleanName('🐸'.repeat(13)), '🐸'.repeat(12));
  assert.equal(cleanName('abcdefghijk lm'), 'abcdefghijk');
  for (const blank of [' \u200b\u202e\u3164 ', '\u200d', '\u200c \u200d', '\u2800', '\n\t', 7, null, undefined, {}]) assert.equal(cleanName(blank), '');
  assert.equal(cleanName('<b>hi</b>'), '<b>hi</b>', 'markup is kept as text');
  assert.equal(cleanName('می\u200cخواهم'), 'می\u200cخواهم', 'a joiner inside a word matters in Persian');
  assert.equal(cleanName('Starlight Unicorn 2', 20), 'Starlight Unicorn 2');
});
test('faces are always drawable', () => {
  assert.equal(cleanFace('9x99999'), '0000000'); assert.equal(cleanFace('4855777'), '4855777'); assert.equal(cleanFace('48'), '4800000');
  for (const none of ['', null, 5, undefined]) assert.equal(cleanFace(none), '');
  for (const n of ['Mochi', 'Zoë', '', 'さくら']) { assert.ok(valid(faceFor(n))); assert.equal(faceFor(n), faceFor(n)); }
  assert.notEqual(faceFor('Mochi'), faceFor('Pickle'));
  for (const r of [0, 0.5, 0.999999]) assert.ok(valid(randomFace(() => r)));
  assert.equal(withPart('0000000', 'hair', 3), '0000300'); assert.equal(withPart('0000000', 'hair', 9), '0000000');
});
test('two players with one name can be told apart', () => {
  assert.equal(apart('joe', 'Joe'), 'joe 2'); assert.equal(apart('Ann', 'Joe'), 'Ann');
});
test('saves gain a profile, and junk in one is cleaned', () => {
  const old = JSON.parse(JSON.stringify(defaultSave())); delete old.profile; old.highScorePct = 40;
  const s = migrateSave(old); assert.deepEqual(s.profile, { name: '', face: '', name2: '', face2: '' }); assert.equal(s.highScorePct, 40);
  assert.ok(ensureFaces(s)); assert.ok(valid(s.profile.face) && valid(s.profile.face2)); const kept = s.profile.face;
  assert.equal(ensureFaces(s), false); assert.equal(migrateSave(JSON.parse(JSON.stringify(s))).profile.face, kept);
  old.profile = { name: '  Joe\u202e and a very long tail', face: '99', name2: 7, face2: {} };
  assert.deepEqual(migrateSave(old).profile, { name: 'Joe and a ve', face: '0000000', name2: '', face2: '' });
});
test('names and faces never change a match', () => {
  const run = (name, face) => {
    const e = new Engine({ mode: 'classic', seed: 77, humans: [{ name, face, creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' }], bots: botsForSeed(77, 'classic') });
    for (let i = 0; i < 3600; i++) { if (i % 6 === 0) e.steer(1, (i / 6 * 3) & 255); e.step(); }
    return e;
  };
  const a = run('Bunny', undefined), b = run('さくら', '4855777');
  assert.equal(a.entity(1).face, faceFor('Bunny')); assert.equal(b.entity(1).face, '4855777');
  assert.deepEqual(a.grid.cells, b.grid.cells);
  assert.deepEqual(a.state.entities.map((x) => [x.x, x.y, x.kills]), b.state.entities.map((x) => [x.x, x.y, x.kills]));
  for (const x of a.state.entities.slice(1)) assert.equal(x.face, faceFor(x.name));
});
test('two-player results name the winner', () => {
  assert.equal(versusTitle(false, true, true, 'Joe'), 'Joe wins!'); assert.equal(versusTitle(false, true, false, 'Zoë'), 'Zoë wins!');
  assert.equal(versusTitle(false, false, true, 'Joe'), 'You win!'); assert.equal(versusTitle(false, false, false, 'Zoë'), 'Zoë wins!');
  assert.equal(versusTitle(true, true, true, 'Joe'), 'It’s a tie!');
});
