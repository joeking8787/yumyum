// @ts-nocheck
import { REWARDS, buyReward, ownsReward } from '../src/meta/cabinet';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatch, xpToNext } from '../src/meta/progression';
import { rollover, questsFor } from '../src/meta/quests';
import { buy, checkUnlocks, syncCosmetics } from '../src/meta/unlocks';
import { defaultSave, loadSave, migrateSave, writeSave, SAVE_KEY } from '../src/storage/save';
import { Recorder, GhostPlayer, decodeChallenge, encodeChallenge, toBase64Url } from '../src/ghosts/replay';
import { Engine, botsForSeed, makeSeed } from '../src/game/engine';
import { decodeMatrix, encodeQr, scanQr } from '../src/net/qr';

const at = (d, h = 12) => new Date(2026, 0, d, h).getTime();
const R = (o = {}) => ({ kind: 'solo', mode: 'classic', pct: 10, kills: 2, score: 1500, clear100: false, deaths: 1, won: false, hadCrown: false, crownSec: 0, bestLoop: 5, durSec: 60, crownBoops: 0, fullBoostSec: 0, size: 'large', keys: 0, ...o });

test('spec formulas', () => {
  const s = defaultSave(), r = applyMatch(s, R(), at(1));
  assert.equal(r.ink, 15 + 30 + 50); assert.equal(r.xp, 150); assert.equal(r.trophies, 20 + 24);
  assert.equal(xpToNext(1), 120); assert.equal(s.progression.level, 2); assert.equal(s.progression.xp, 30);
});
test('multiplayer: ink capped at 100, no trophies, no quests', () => {
  for (const kind of ['2p', 'p2p', 'ghost']) {
    const s = defaultSave(), r = applyMatch(s, R({ kind, pct: 100, kills: 20, clear100: true, bestLoop: 50, ghostBeaten: kind === 'ghost' }), at(1));
    assert.equal(r.ink, 100); assert.equal(r.trophies, 0); assert.equal(s.progression.trophies, 0); assert.ok(!s.streak.quests.some((q) => q.claimed)); assert.equal(s.totalKills, 0);
  }
});
test('streak grows daily, resets on a gap', () => {
  const s = defaultSave();
  for (const d of [1, 2, 3]) applyMatch(s, R(), at(d));
  assert.equal(s.streak.currentDays, 3); assert.ok(s.unlocks.unlockedCreatures.includes('hamster'));
  assert.equal(applyMatch(s, R(), at(3, 15)).lines.some((l) => l[0].startsWith('First')), false);
  applyMatch(s, R(), at(5)); assert.equal(s.streak.currentDays, 1); assert.equal(s.streak.bestDays, 3);
});
test('clock rollback freezes quests, bonus and streak without resetting', () => {
  const s = defaultSave(); applyMatch(s, R(), at(4)); applyMatch(s, R({ bestLoop: 20 }), at(5));
  const before = JSON.stringify(s.streak); rollover(s, at(4)); assert.equal(JSON.stringify(s.streak), before);
  const r = applyMatch(s, R({ bestLoop: 20 }), at(4));
  assert.equal(r.lines.some((l) => /First|Wonder/.test(l[0])), false); assert.equal(s.streak.currentDays, 2); assert.equal(s.streak.lastSeenEpochMs, at(5));
  applyMatch(s, R(), at(6)); assert.equal(s.streak.currentDays, 3);
});
test('daily quests are deterministic', () => { assert.deepEqual(questsFor('2026-01-01'), questsFor('2026-01-01')); assert.equal(questsFor('x').length, 3); });
test('unlocks and purchases are idempotent', () => {
  const s = defaultSave(); s.progression.ink = 400;
  assert.ok(buy(s, 'critter', 'shiba')); assert.ok(!buy(s, 'critter', 'shiba')); assert.equal(s.progression.ink, 250);
  assert.ok(!buy(s, 'critter', 'axolotl')); assert.ok(!buy(s, 'critter', 'unicorn'));
  s.progression.level = 9; assert.ok(checkUnlocks(s).length > 0); assert.equal(checkUnlocks(s).length, 0);
});
test('corrupt, hostile, v1 and quota-failing storage', () => {
  const mem = (t) => ({ getItem: (k) => (k === SAVE_KEY ? t : null), setItem() {} });
  for (const t of ['{bad', '[]', 'null', '5', '{"version":9}']) { const r = loadSave(mem(t)); assert.deepEqual(r.save, defaultSave()); assert.ok(r.notice); }
  assert.ok(loadSave({ getItem() { throw new Error('blocked'); } }).notice);
  assert.equal(writeSave({ setItem() { throw new Error('quota'); } }, defaultSave()), false);
  const v1 = migrateSave({ version: 1, highScorePct: 44, unlocks: { unlockedCreatures: ['fox', 'fox', 7] }, progression: { ink: 'lots', level: 0 } });
  assert.equal(v1.version, 2); assert.equal(v1.highScorePct, 44); assert.deepEqual(v1.unlocks.unlockedCreatures, ['bunny', 'cat', 'fox']); assert.equal(v1.progression.ink, 0);
  assert.deepEqual(migrateSave(JSON.parse(JSON.stringify(v1))), v1);
});
test('feats keep the best single match and unlock outfits once', () => {
  const s = defaultSave(); let r = applyMatch(s, R({ pct: 9.9, kills: 4 }), at(1)); assert.deepEqual(s.unlocks.outfits, []);
  applyMatch(s, R({ pct: 3, kills: 3 }), at(1)); assert.equal(s.feats.boops, 4); assert.equal(s.feats.pct, 9.9); assert.deepEqual(s.unlocks.outfits, []);
  r = applyMatch(s, R({ pct: 25, kills: 10, crownBoops: 1, fullBoostSec: 10, bestLoop: 20 }), at(1));
  assert.deepEqual([...s.unlocks.outfits].sort(), ['acorn', 'antenna', 'flower', 'goggles', 'jester', 'ninja', 'viking']);
  assert.ok(r.news.includes('New outfit: Viking Helmet'));
  assert.ok(!applyMatch(s, R({ pct: 25, kills: 10 }), at(1)).news.some((n) => n.startsWith('New outfit')));
});
test('only main-menu matches count towards outfits', () => {
  for (const kind of ['ghost', '2p', 'p2p']) { const s = defaultSave(); applyMatch(s, R({ kind, pct: 100, kills: 20 }), at(1)); assert.deepEqual(s.unlocks.outfits, []); }
});
test('a save from before outfits carries over', () => {
  const old = JSON.parse(JSON.stringify(defaultSave())); delete old.feats; delete old.unlocks.outfits; delete old.selected.outfit; old.highScorePct = 61; old.progression.ink = 77;
  const s = migrateSave(old); checkUnlocks(s);
  assert.equal(s.progression.ink, 77); assert.equal(s.selected.outfit, 'none'); assert.deepEqual([...s.unlocks.outfits].sort(), ['acorn', 'explorer', 'flower']);
  old.selected.outfit = 'viking'; assert.equal(migrateSave(old).selected.outfit, 'none');
  s.selected.outfit = 'acorn'; assert.equal(migrateSave(JSON.parse(JSON.stringify(s))).selected.outfit, 'acorn');
});
test('smaller maps pay less for turf and clears, but the same for boops', () => {
  const pay = (size, mode = 'classic') => { const s = defaultSave(), p = applyMatch(s, R({ size, mode, pct: 100, clear100: true, kills: 2 }), at(1)); return [...['Turf', 'Full clear', 'Boops'].map((l) => p.lines.find((x) => x[0] === l)[1]), p.trophies]; };
  assert.deepEqual(pay('large'), [150, 120, 30, 374]); assert.deepEqual(pay('medium'), [120, 96, 30, 304]); assert.deepEqual(pay('small'), [90, 72, 30, 234]);
  assert.deepEqual(pay('small', 'giant'), pay('large'));
});
test('match options load safely', () => {
  const s = defaultSave(); assert.equal(s.settings.mapSize, 'medium'); assert.equal(s.settings.players, 0);
  for (const [bad, good] of [[{ mapSize: 'huge', players: 99 }, ['medium', 0]], [{ mapSize: 'small', players: 10 }, ['small', 10]]]) { const t = migrateSave({ version: 2, settings: bad }).settings; assert.deepEqual([t.mapSize, t.players], good); }
});
test('keys bank once and buy each reward once', () => {
  const s = defaultSave(), r = R({ keys: 3 }); applyMatch(structuredClone(s), r, at(1)); assert.equal(s.progression.keys, 0);
  applyMatch(s, r, at(1)); assert.equal(s.progression.keys, 3);
  assert.ok(!buyReward(s, 'mouse')); assert.ok(buyReward(s, 'comet')); assert.ok(!buyReward(s, 'comet'));
  assert.equal(s.progression.keys, 0); assert.ok(s.unlocks.trails.includes('comet'));
});
test('the cabinet costs 40 keys, and spares become 25 Ink', () => {
  const s = defaultSave(); s.progression.keys = 42; assert.equal(REWARDS.reduce((n, r) => n + r.keys, 0), 40);
  for (const r of REWARDS) { assert.ok(!ownsReward(s, r)); assert.ok(buyReward(s, r.id), r.id); assert.ok(ownsReward(s, r)); }
  assert.equal(s.progression.keys, 0); assert.equal(s.progression.ink, 50);
  const p = applyMatch(s, R({ keys: 2 }), at(1)); assert.deepEqual(p.lines.find((l) => l[0] === 'Spare keys'), ['Spare keys', 50]); assert.equal(s.progression.keys, 0);
});
test('key rewards come only from keys', () => {
  const s = defaultSave(); s.unlocks.unlockedCreatures.push('mouse', 'phoenix'); syncCosmetics(s.unlocks);
  assert.ok(!s.unlocks.trails.includes('comet')); assert.ok(!s.unlocks.victoryFx.includes('firework'));
  Object.assign(s.feats, { pct: 100, boops: 999, crownBoops: 99, fullBoostSec: 999, loop: 100 }); checkUnlocks(s); assert.ok(!s.unlocks.outfits.includes('wizard'));
  assert.ok(!buy(s, 'theme', 'moonlit')); assert.ok(!buyReward(s, 'nonsense'));
});
test('only matches from the main menu bank keys, and old saves start with none', () => {
  const s = defaultSave(); applyMatch(s, R({ kind: 'ghost', keys: 2 }), at(1)); assert.equal(s.progression.keys, 0);
  assert.equal(migrateSave({ version: 2, progression: { ink: 5 } }).progression.keys, 0); assert.equal(migrateSave({ version: 2, progression: { keys: 7 } }).progression.keys, 7);
});
test('each map size keeps its own fastest clear, and an old record stays', () => {
  const s = migrateSave({ version: 2, bestTimeTo100Sec: 250 }), clear = (size, durSec, mode = 'classic') => applyMatch(s, R({ size, mode, durSec, clear100: true, pct: 100 }), at(1));
  clear('small', 80); clear('medium', 140); clear('small', 95);
  assert.equal(s.bestTimeTo100Sec, 250); assert.deepEqual(s.fastest, { small: 80, medium: 140 });
  clear('large', 240); assert.equal(s.bestTimeTo100Sec, 240); clear('small', 200, 'giant'); assert.equal(s.bestTimeTo100Sec, 200, 'Giant Arena counts as full size');
  assert.deepEqual(migrateSave(JSON.parse(JSON.stringify(s))).fastest, { small: 80, medium: 140 });
});
