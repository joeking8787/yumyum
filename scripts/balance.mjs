// Compares who ends up with the land when winners keep it and when nobody does. Run: node scripts/balance.mjs
import { build } from 'esbuild';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const MATCHES = 60, SECONDS = 120, RULES = [0, 0.5, 1], out = new URL('../.test-build/balance-engine.mjs', import.meta.url);

if (isMainThread) {
  await build({ stdin: { contents: "export * from './src/game/engine';", resolveDir: new URL('..', import.meta.url).pathname }, bundle: true, platform: 'node', format: 'esm', outfile: out.pathname, logLevel: 'error' });
  const n = Math.max(1, Math.min(8, availableParallelism() - 1)), rows = [];
  await Promise.all(Array.from({ length: n }, (_, part) => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { part, n } });
    w.on('message', (r) => rows.push(...r)); w.on('error', fail); w.on('exit', done);
  })));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, avg = {};
  for (const rule of RULES) {
    const mine = rows.filter((r) => r.rule === rule), top = mine.map((r) => r.top);
    avg[rule] = mean(top);
    console.log(`share ${rule}: ${mine.length} matches  leader ${avg[rule].toFixed(1)}% on average, ${Math.max(...top).toFixed(1)}% at most, over half the arena in ${top.filter((v) => v > 50).length}  still standing ${mean(mine.map((r) => r.alive)).toFixed(1)}`);
    console.log('      leader by league: ' + [0, 1, 2, 3, 4, 5, 6].map((l) => mean(mine.filter((r) => r.league === l).map((r) => r.top)).toFixed(0) + '%').join('  '));
  }
  for (const rule of RULES.slice(1)) console.log(`share ${rule}: ratio ${(avg[rule] / avg[0]).toFixed(2)} (limit 1.50)`);
} else {
  const { Engine, botsForSeed, makeSeed } = await import(out.href), { part, n } = workerData, rows = [];
  for (let i = part; i < MATCHES; i += n) for (const landShare of RULES) {
    const seed = makeSeed(i % 7, (i + 0.5) / MATCHES), e = new Engine({ mode: 'classic', seed, humans: [], bots: botsForSeed(seed, 'classic'), landShare });
    while (e.state.phase === 'playing' && e.tick < SECONDS * 60) { e.step(); e.takeEvents(); }
    rows.push({ rule: landShare, league: i % 7, top: e.pct(e.ranking()[0].id), alive: e.state.entities.filter((x) => x.alive).length });
  }
  parentPort.postMessage(rows);
}
