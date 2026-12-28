// Bundles each test with the esbuild that ships inside Vite, then runs it in Node.
import { build } from 'esbuild';
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
const only = process.argv[2];
const files = readdirSync('tests').filter((f) => f.endsWith('.test.ts') && (!only || f.includes(only)));
const codes = await Promise.all(files.map(async (f) => {
  const out = `.test-build/${f}.mjs`;
  await build({ entryPoints: [`tests/${f}`], bundle: true, loader: { '.mp3': 'dataurl' }, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
  return new Promise((done) => {
    const p = spawn(process.execPath, ['--test', '--test-reporter=spec', out]);
    let text = '';
    p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
    p.on('close', (code) => { console.log(`--- ${f}\n${text}`); done(code); });
  });
}));
process.exit(codes.some(Boolean) ? 1 : 0);
