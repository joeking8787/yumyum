// Compares who ends up with the land when winners keep it and when nobody does, then plays Battle to
// check that no powerup decides matches and that comebacks happen. Run: node scripts/balance.mjs
import { build } from 'esbuild';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const MATCHES = 60, SECONDS = 120, RULES = [0, 0.5, 1], BATTLES = 300, SIZES = ['small', 'medium', 'large'], out = new URL('../.test-build/balance-engine.mjs', import.meta.url);

if (isMainThread) {
  await build({ stdin: { contents: "export * from './src/game/engine';", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, platform: 'node', format: 'esm', outfile: out.pathname, logLevel: 'error' });
  const n = Math.max(1, Math.min(8, availableParallelism() - 1)), rows = [];
  await Promise.all(Array.from({ length: n }, (_, part) => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { part, n } });
    w.on('message', (r) => rows.push(...r)); w.on('error', fail); w.on('exit', done);
  })));
  const battles = rows.filter((r) => r.battle);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, avg = {};
  for (const rule of RULES) {
    const mine = rows.filter((r) => r.rule === rule), top = mine.map((r) => r.top);
    avg[rule] = mean(top);
    console.log(`share ${rule}: ${mine.length} matches  leader ${avg[rule].toFixed(1)}% on average, ${Math.max(...top).toFixed(1)}% at most, over half the arena in ${top.filter((v) => v > 50).length}  still standing ${mean(mine.map((r) => r.alive)).toFixed(1)}`);
    console.log('      leader by league: ' + [0, 1, 2, 3, 4, 5, 6].map((l) => mean(mine.filter((r) => r.league === l).map((r) => r.top)).toFixed(0) + '%').join('  '));
  }
  for (const rule of RULES.slice(1)) console.log(`share ${rule}: ratio ${(avg[rule] / avg[0]).toFixed(2)} (limit 1.50)`);
  const pc = (n, of) => `${(n / of * 100).toFixed(0)}%`;
  for (const size of SIZES) {
    const b = battles.filter((r) => r.size === size), count = (f) => b.filter(f).length;
    console.log(`battle ${size}: ${b.length} matches  leader at Final Lap wins ${pc(count((r) => r.led), b.length)} (45 to 75%)  winner's last powerup: ${['bubble', 'zoom', 'jam'].map((k) => `${k} ${pc(count((r) => r.last === k), b.length)}`).join(', ')}, none ${pc(count((r) => !r.last), b.length)} (each under 60%)`);
    console.log(`      winner's turf ${mean(b.map((r) => r.top)).toFixed(1)}%  knock-outs ${mean(b.map((r) => r.outs)).toFixed(1)}  used ${['bubble', 'zoom', 'jam'].map((k) => `${k} ${mean(b.map((r) => r.used[k])).toFixed(1)}`).join(', ')}  last one standing in ${pc(count((r) => r.early), b.length)}`);
  }
} else {
  const { Engine, botsForSeed, makeSeed } = await import(out.href), { part, n } = workerData, rows = [];
  for (let i = part; i < MATCHES; i += n) for (const landShare of RULES) {
    const seed = makeSeed(i % 7, (i + 0.5) / MATCHES), e = new Engine({ mode: 'classic', seed, humans: [], bots: botsForSeed(seed, 'classic'), landShare });
    while (e.state.phase === 'playing' && e.tick < SECONDS * 60) { e.step(); e.takeEvents(); }
    rows.push({ rule: landShare, league: i % 7, top: e.pct(e.ranking()[0].id), alive: e.state.entities.filter((x) => x.alive).length });
  }
  // Battle opens at Slate League, so leagues 1 to 6.
  for (let i = part; i < BATTLES; i += n) for (const size of SIZES) {
    const seed = makeSeed(1 + i % 6, (i + 0.5) / BATTLES), e = new Engine({ mode: 'battle', size, seed, humans: [], bots: botsForSeed(seed, 'battle', 5, size) });
    const last = [], used = { bubble: 0, zoom: 0, jam: 0 };
    let lead = 0, outs = 0, early = false;
    while (e.state.phase === 'playing') {
      e.step();
      for (const v of e.takeEvents()) {
        if (v.t === 'use') { last[v.id] = v.kind; used[v.kind]++; }
        if (v.t === 'kill') outs++;
        if (v.t === 'finalLap') lead = e.ranking()[0].id;
        if (v.t === 'timeup') early = v.last !== undefined;
      }
    }
    const win = e.ranking()[0];
    rows.push({ battle: true, size, led: win.id === lead, last: last[win.id], used, outs, early, top: e.pct(win.id) });
  }
  parentPort.postMessage(rows);
}
