// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed, apart, cleanFace, cleanName, ensureFaces, faceFor, randomFace, withPart } from '../src/meta/faces';
import { CHARACTERS, ownsCharacter, ownsItem } from '../src/meta/characters';
import { applyMatch } from '../src/meta/progression';
import { defaultSave, migrateSave } from '../src/storage/save';
import { versusTitle } from '../src/render/screens';
import { Engine, botsForSeed } from '../src/game/engine';

const valid = (f) => f.length === 5 && f === cleanFace(f);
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
  assert.equal(cleanFace('zxz9z'), '00000'); assert.equal(cleanFace('b5547'), 'b5547'); assert.equal(cleanFace('45'), '45000'); assert.equal(cleanFace('4855777').length, 5);
  for (const none of ['', null, 5, undefined]) assert.equal(cleanFace(none), '');
  for (const n of ['Mochi', 'Zoë', '', 'さくら']) { assert.ok(valid(faceFor(n))); assert.equal(faceFor(n), faceFor(n)); }
  assert.notEqual(faceFor('Mochi'), faceFor('Pickle'));
  assert.equal(withPart('00000', 'eyes', 3), '03000'); assert.equal(withPart('00000', 'eyes', 9), '00000');
  assert.equal(withPart('01234', 'character', 11), 'b1204', 'items stay with their character'); assert.equal(withPart('01234', 'character', 0), '01234');
});
test('characters unlock by level, and items by playing as them', () => {
  const s = defaultSave(); s.profile.face = '00000'; s.profile.face2 = '20000';
  assert.deepEqual(Object.keys(s.plays), CHARACTERS.map((c) => c.id));
  assert.deepEqual(CHARACTERS.filter((_, i) => ownsCharacter(s, i)).map((c) => c.id), ['cat', 'bunny', 'mochi']);
  const play = (kind, score = 0, quit = false) => applyMatch(s, { kind, mode: 'classic', size: 'medium', pct: 1, kills: 0, score, clear100: false, deaths: 1, won: false, hadCrown: false, crownSec: 0, bestLoop: 0, durSec: 9, crownBoops: 0, fullBoostSec: 0, keys: 0, quit }, Date.now()).news;
  assert.ok(!play('solo').some((n) => n.startsWith('New item'))); assert.ok(!ownsItem(s, 0, 1));
  play('solo', 0, true); assert.equal(s.plays.cat, 1, 'quitting does not count');
  assert.deepEqual(play('ghost').filter((n) => n.startsWith('New item')), ['New item for Cat: Ribbon']); assert.ok(ownsItem(s, 0, 1) && !ownsItem(s, 0, 2) && !ownsItem(s, 1, 1));
  assert.equal(s.plays.mochi, 0); play('2p'); assert.deepEqual([s.plays.cat, s.plays.mochi], [3, 1]);
  s.profile.face2 = '01000'; play('2p'); assert.equal(s.plays.cat, 4, 'one match counts once');
  assert.ok(play('solo', 1200).includes('New character: Bear')); assert.ok(!play('solo').includes('New character: Bear'), 'announced once');
});
test('nobody wears what they have not unlocked', () => {
  const s = defaultSave(); s.profile.face = 'b1213'; s.profile.face2 = '11243';
  assert.ok(ensureFaces(s)); assert.deepEqual([s.profile.face, s.profile.face2], ['01203', '11203']);
  for (let i = 0; i < 300; i++) { const f = randomFace(s); assert.ok(valid(f)); assert.equal(allowed(s, f), f); }
  for (const r of [0, 0.5, 0.999999]) assert.ok(valid(randomFace(s, () => r)));
  s.progression.level = 22; s.plays.panda = 20; s.profile.face = 'b1243'; assert.equal(ensureFaces(s), false);
  const back = migrateSave(JSON.parse(JSON.stringify(s))); assert.equal(back.plays.panda, 20); assert.equal(back.profile.face, 'b1243');
});
test('two players with one name can be told apart', () => {
  assert.equal(apart('joe', 'Joe'), 'joe 2'); assert.equal(apart('Ann', 'Joe'), 'Ann');
});
test('saves gain a profile, and junk in one is cleaned', () => {
  const old = JSON.parse(JSON.stringify(defaultSave())); delete old.profile; old.highScorePct = 40;
  const s = migrateSave(old); assert.deepEqual(s.profile, { name: '', face: '', name2: '', face2: '' }); assert.equal(s.highScorePct, 40);
  assert.ok(ensureFaces(s)); assert.ok(valid(s.profile.face) && valid(s.profile.face2)); const kept = s.profile.face;
  assert.equal(ensureFaces(s), false); assert.equal(migrateSave(JSON.parse(JSON.stringify(s))).profile.face, kept);
  old.profile = { name: '  Joe\u202e and a very long tail', face: 'zz', name2: 7, face2: {} };
  assert.deepEqual(migrateSave(old).profile, { name: 'Joe and a ve', face: '00000', name2: '', face2: '' });
});
test('names and faces never change a match', () => {
  const run = (name, face) => {
    const e = new Engine({ mode: 'classic', seed: 77, humans: [{ name, face, creatureId: 'bunny', color: '#FFC4A3', pattern: 'dots' }], bots: botsForSeed(77, 'classic') });
    for (let i = 0; i < 3600; i++) { if (i % 6 === 0) e.steer(1, (i / 6 * 3) & 255); e.step(); }
    return e;
  };
  const a = run('Bunny', undefined), b = run('さくら', 'b5547');
  assert.equal(a.entity(1).face, faceFor('Bunny')); assert.equal(b.entity(1).face, 'b5547');
  assert.deepEqual(a.grid.cells, b.grid.cells);
  assert.deepEqual(a.state.entities.map((x) => [x.x, x.y, x.kills]), b.state.entities.map((x) => [x.x, x.y, x.kills]));
  for (const x of a.state.entities.slice(1)) assert.equal(x.face, faceFor(x.name));
});
test('two-player results name the winner', () => {
  assert.equal(versusTitle(false, true, true, 'Joe'), 'Joe wins!'); assert.equal(versusTitle(false, true, false, 'Zoë'), 'Zoë wins!');
  assert.equal(versusTitle(false, false, true, 'Joe'), 'You win!'); assert.equal(versusTitle(false, false, false, 'Zoë'), 'Zoë wins!');
  assert.equal(versusTitle(true, true, true, 'Joe'), 'It’s a tie!');
});
