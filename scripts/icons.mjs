// Regenerates public/icons from the game's own critter art. Needs Playwright: node scripts/icons.mjs
import { build } from 'esbuild';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const js = (await build({ stdin: { contents: `import { drawCritter, critter } from './src/render/creatures'; import { facetTile } from './src/render/textures'; window.paint = (S, pad) => {
  const el = document.querySelector('canvas'); el.width = el.height = S; const c = el.getContext('2d'); c.scale(S / 512, S / 512);
  c.fillStyle = '#A8E6CF'; c.fillRect(0, 0, 512, 512); c.fillStyle = c.createPattern(facetTile(), 'repeat'); c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#D98F69'; c.beginPath(); c.arc(256, 486, 300, 0, 7); c.fill(); c.fillStyle = '#FFC4A3'; c.beginPath(); c.arc(256, 460, 300, 0, 7); c.fill(); c.fillStyle = c.createPattern(facetTile(), 'repeat'); c.fill();
  c.translate(256, 318 - pad * 20); drawCritter(c, critter('bunny'), 168 - pad * 34, { t: 0, turn: 0, blink: false, squash: 0, flip: false, crown: false, tint: '#FFF3EA' }); };`, resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'iife' })).outputFiles[0].text;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 512, height: 512 } });
await p.setContent('<style>body{margin:0}canvas{display:block}</style><canvas></canvas>'); await p.addScriptTag({ content: js });
for (const [name, size, pad] of [['apple-180', 180, 0], ['icon-192', 192, 0], ['icon-512', 512, 0], ['maskable-512', 512, 1]]) {
  await p.evaluate(([s, q]) => window.paint(s, q), [size, pad]);
  await p.locator('canvas').screenshot({ path: `public/icons/${name}.png` });
}
await b.close();
