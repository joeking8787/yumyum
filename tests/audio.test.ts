// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { biteNotes, Streak } from '../src/audio/sfx';

test('bigger loops play more notes and start deeper', () => {
  const small = biteNotes(0.3, 0), big = biteNotes(12, 0);
  assert.ok(big.length > small.length); assert.ok(big[0] < small[0]); assert.ok(biteNotes(100, 0).length <= 9);
});
test('notes always climb, and a streak lifts them', () => {
  for (const gain of [0, 1, 5, 50]) for (let s = 0; s < 8; s++) {
    const n = biteNotes(gain, s); assert.ok(n.every((f, i) => i === 0 || f > n[i - 1]));
    if (s) assert.ok(n[0] > biteNotes(gain, s - 1)[0]);
  }
});
test('a streak grows within 6 s, tops out, and restarts after a gap or a reset', () => {
  const s = new Streak();
  assert.equal(s.hit(0), 0); assert.equal(s.hit(5), 1); assert.equal(s.hit(10.9), 2); assert.equal(s.hit(17), 0);
  for (let i = 1; i < 20; i++) s.hit(17 + i); assert.equal(s.hit(37), 7);
  s.reset(); assert.equal(s.hit(37.1), 0);
});
