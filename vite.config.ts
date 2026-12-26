import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

/** Writes the hashed bundle names into dist/sw.js so the whole app shell is precached. */
function precache(): Plugin {
  let files: string[] = [];
  return {
    name: 'yumyum-precache',
    apply: 'build',
    writeBundle(_opts, bundle) {
      files = Object.keys(bundle).filter((f) => f !== 'index.html');
    },
    closeBundle() {
      const hash = createHash('sha1').update(readFileSync('dist/index.html'));
      hash.update(files.join());
      hash.update(readFileSync('public/manifest.webmanifest'));
      const src = readFileSync('dist/sw.js', 'utf8')
        .replace('/*__ASSETS__*/', files.map((f) => `'./${f}'`).join(', '))
        .replace('__BUILD__', hash.digest('hex').slice(0, 8));
      writeFileSync('dist/sw.js', src);
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'es2020', modulePreload: { polyfill: false } },
  plugins: [precache()],
});
