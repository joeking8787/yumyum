// @ts-nocheck
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatch, xpToNext } from '../src/meta/progression';
import { rollover, questsFor } from '../src/meta/quests';
import { buy, checkUnlocks } from '../src/meta/unlocks';
import { defaultSave, loadSave, migrateSave, writeSave, SAVE_KEY } from '../src/storage/save';
import { Recorder, GhostPlayer, decodeChallenge, encodeChallenge, toBase64Url } from '../src/ghosts/replay';
import { Engine, botsForSeed, makeSeed } from '../src/game/engine';
import { decodeMatrix, encodeQr, scanQr } from '../src/net/qr';

const LONG = 'YUM.1.1z141z.classic.Bunny.bunny.432.3.120000.' + Array.from({ length: 1600 }, (_, i) => 'ABCDEFGHabcdefgh01234567-_'[(i * i + 7 * i) % 26]).join('') + '.1abcde';
test('QR matrix round trip, with damage', () => {
  for (const n of [1, 14, 60, 130, 300, 700, 1700, 2300]) for (const l of ['L', 'M']) {
    const t = Array.from({ length: n }, (_, i) => String.fromCharCode(33 + (i * 31 + n) % 90)).join(''), m = encodeQr(t, l);
    assert.equal(decodeMatrix(m), t);
    for (let k = 0; k < Math.floor(n / 25); k++) m.dark[m.size * (10 + k % (m.size - 20)) + 12 + (k * 17) % (m.size - 24)] ^= 1;
    assert.equal(decodeMatrix(m), t, 'damaged ' + n);
  }
});
/** Renders a code as a camera would see it: turned, tilted, dim, uneven and noisy. */
function photo(m, w, h, rot, tilt, px, bright) {
  const img = new Uint8ClampedArray(w * h * 4), s = Math.sin(rot), c = Math.cos(rot), half = m.size / 2 + 4; let r = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0; for (const [ox, oy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
      const dx = (x + ox - w / 2) / px, dy = (y + oy - h / 2) / px, z = 1 / (1 - tilt * dy / half), u = (dx * c + dy * s) * z, v = (-dx * s + dy * c) * z;
      const gx = Math.floor(u + m.size / 2), gy = Math.floor(v + m.size / 2);
      sum += Math.abs(u) > half || Math.abs(v) > half ? 90 : gx >= 0 && gy >= 0 && gx < m.size && gy < m.size && m.dark[gy * m.size + gx] ? 25 : 235;
    }
    r = (r * 1103515245 + 12345) & 0x7fffffff;
    const val = (sum / 4) * bright * (0.7 + 0.5 * x / w) + (r >> 16) % 14; img.set([val, val, val, 255], (y * w + x) * 4);
  }
  return img;
}
test('QR scanner reads turned, tilted, dim photos', () => {
  const t = 'YYO|aB3d|0123456789abcdefghijklmn|' + 'q'.repeat(43) + '|192.168.43.121:54321', m = encodeQr(t); const miss = []; let ok = 0, n = 0, ms = 0;
  for (const rot of [0, 0.15, -0.3, 0.6, 1.57, 2.4, 3.1, -2]) for (const tilt of [0, 0.12, 0.2]) for (const px of [4.2, 6]) for (const b of [1, 0.3]) {
    const img = photo(m, 480, 480, rot, tilt, px, b), t0 = performance.now(); n++; if (scanQr(img, 480, 480) === t) ok++; else miss.push([rot, tilt, px, b].join('/')); ms += performance.now() - t0;
  }
  console.log(miss.join(' ')); console.log(`scanner: ${ok}/${n} at ${(ms / n).toFixed(0)} ms, size ${m.size}`); assert.ok(ok / n > 0.9);
  assert.equal(scanQr(new Uint8ClampedArray(480 * 480 * 4).fill(120), 480, 480), null);
});
test('long ghost code scans from a sharp picture', () => { const m = encodeQr(LONG, 'L'); console.log('ghost QR size', m.size); assert.equal(scanQr(photo(m, 1000, 1000, 0.05, 0, 5.2, 1), 1000, 1000), LONG); });
