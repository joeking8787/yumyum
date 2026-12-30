// Renders every sound in Chromium and checks it is audible, ends, and never clips. Run: node tests/audio.mjs
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const { outputFiles } = await build({ entryPoints: ['src/audio/sfx.ts'], bundle: true, loader: { '.mp3': 'dataurl' }, write: false, format: 'iife', globalName: 'Y' });
const browser = await chromium.launch(), page = await browser.newPage();
await page.addScriptTag({ content: outputFiles[0].text });
const render = (steps, on = true, voices = true) => page.evaluate(async ([steps, on, voices]) => {
  const real = window.AudioContext; let c;
  window.AudioContext = function () { return (c = new OfflineAudioContext(1, 44100 * 9, 44100)); };
  const s = new Y.Sfx(); s.on = on; s.unlock(); window.AudioContext = real; if (voices) await s.ready;
  for (const [name, ...args] of steps) s[name](...args);
  const d = (await c.startRendering()).getChannelData(0); let peak = 0, end = 0, steady = 0;
  d.forEach((v, i) => { const a = Math.abs(v); if (a > peak) peak = a; if (a > 0.002) end = i / 44100; if (i > 44100 && a > steady) steady = a; });
  return { peak, end, steady };
}, [steps, on, voices]);
const one = { peel: [], 'capture small': ['capture', 0.3], 'capture huge': ['capture', 20], 'boop me': ['boop', 'me'], 'boop win': ['boop', 'win'], 'boop near': ['boop', 'near'], crown: [], boost: [], victory: [], tap: [], coin: [], tick: [], pickup: [], bubble: [], zoom: [], jam: [], finalLap: [], suddenDeath: [], softTick: [] };
try {
  const got = {};
  for (const [name, call] of Object.entries(one)) {
    const step = call.length ? call : [name], r = got[name] = await render([step]);
    console.log(`${name.padEnd(14)} peak ${r.peak.toFixed(3)}  ends ${r.end.toFixed(2)} s`);
    assert.ok(r.peak > 0.02, `${name} is too quiet`); assert.ok(r.peak < 0.95, `${name} clips`); assert.ok(r.end < (name === 'victory' ? 8 : 1.5), `${name} never ends`);
    assert.equal((await render([step], false)).peak, 0, `${name} ignores the Sound setting`);
    assert.equal((await render([['sleep'], step])).peak, 0, `${name} plays while hidden`);
  }
  assert.ok(got['boop near'].peak < got['boop win'].peak); assert.ok(got.softTick.peak < got.tick.peak / 1.5, 'the Final Lap tick stays soft');
  const pile = await render([['capture', 20], ['boop', 'win'], ['victory'], ['crown'], ['motion', 1, 1]]);
  console.log(`everything     peak ${pile.peak.toFixed(3)}`); assert.ok(pile.peak <= 1, 'a pile-up clips');
  const once = await render([['victory']]), twice = await render([['victory'], ['victory']]);
  assert.ok(Math.abs(once.peak - twice.peak) < 0.15, 'the song never doubles up');
  assert.ok((await render([['victory'], ['hush']])).end < 1, 'a new match fades the song'); assert.ok((await render([['victory'], ['sleep']])).end < 1, 'hiding the game does too');
  assert.ok(once.end > 6, 'the whole song plays'); assert.ok(got['boop win'].end > 0.55, 'the recorded yum yum plays');
  const bare = await render([['victory']], true, false);
  assert.ok(bare.peak > 0.1 && bare.end < 1, 'chimes stand in until the song has loaded');
  const glide = await render([['motion', 1, 0]]), gust = await render([['motion', 0, 1]]);
  console.log(`glide          peak ${glide.steady.toFixed(3)}\nwhoosh         peak ${gust.steady.toFixed(3)}`);
  assert.ok(glide.steady < got.peel.peak / 2 && glide.steady < got.tap.peak / 2, 'the glide stays in the background');
  assert.ok(glide.steady > 0.004 && glide.end > 2.9 && gust.end > 2.9, 'steady sounds hold');
  assert.ok((await render([['motion', 1, 1], ['motion']])).end < 0.8, 'pausing silences them');
  assert.equal((await render([['motion', 1, 1]], false)).peak, 0);
} finally { await browser.close(); }
