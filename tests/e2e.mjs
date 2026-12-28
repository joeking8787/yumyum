// Plays the built game in Chromium. Run: npm run build && node tests/e2e.mjs [scratch dir for screenshots]
import { createRequire } from 'node:module';
import { preview } from 'vite';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.argv[2], server = await preview({ preview: { port: 4199 } }), URL_ = 'http://localhost:4199/';
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errors = [];
async function open(size, opts = {}, seed) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...opts });
  if (seed) await ctx.addInitScript((s) => { if (!localStorage.getItem('yumyum_save_v2')) localStorage.setItem('yumyum_save_v2', s); }, seed);
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.stack)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(URL_); await p.waitForSelector('text=Play');
  return p;
}
const shot = (p, n) => (shots ? p.screenshot({ path: `${shots}/e-${n}.png` }) : null);
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('yumyum_save_v2')));
/** Runs out of home in a straight line, then circles into its own ribbon. */
async function crash(p, keys = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
  for (let i = 0; i < 60 && !(await p.$('.sheet')); i++) { const k = keys[i % 4]; await p.keyboard.down(k); await p.waitForTimeout(i === 0 ? 1500 : 390); await p.keyboard.up(k); }
}
const tests = {
  async solo() {
    const p = await open([1100, 720]);
    await p.click('text=Play'); await crash(p);
    await p.waitForSelector('text=Booped!'); await shot(p, 'end');
    assert.equal((await saved(p))?.gamesPlayed ?? 0, 0, 'not banked while Keep going is open');
    await p.click('text=Keep going'); await p.waitForTimeout(400); assert.equal(await p.$('.sheet'), null);
    await crash(p); await p.waitForSelector('text=Keep going (1 left)'); assert.equal(await p.$('text=Share as a ghost'), null);
    await p.click('text=Menu'); await p.waitForSelector('.menu');
    const s = await saved(p); assert.equal(s.gamesPlayed, 1); assert.ok(s.progression.ink >= 50); assert.equal(s.streak.currentDays, 1); assert.ok(s.feats.pct > 0, 'feats recorded from a real match');
    await p.click('text=Quests'); await shot(p, 'quests');
  },
  async ghost() {
    const p = await open([1100, 720]);
    await p.click('text=Play'); await crash(p); await p.click('text=Share as a ghost'); await p.waitForSelector('#qr'); await shot(p, 'share');
    const code = await p.inputValue('#code'); assert.match(code, /^YUM\.4\./);
    await p.click('text=Keep in my ghosts'); await p.click('.sheet >> text=Back');
    await p.fill('#code', 'YUM.2' + code.slice(5)); await p.click('text=Race this code'); assert.match(await p.textContent('#err'), /older version/);
    await p.fill('#code', code.slice(0, -4)); await p.click('text=Race this code'); assert.ok(await p.isVisible('#err'));
    await p.click('[data-act=ghost-race]'); await p.waitForTimeout(1800); assert.match(await p.textContent('#h-race'), /ghost: \d/); await shot(p, 'race');
    await crash(p); await p.waitForSelector('text=/ghost/i'); const s = await saved(p); assert.equal(s.multiplayer.savedGhosts.length, 1); assert.equal(s.progression.trophies >= 0, true);
  },
  async touch() {
    const p = await open([390, 844], { hasTouch: true, isMobile: true }), cdp = await p.context().newCDPSession(p);
    const t = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    await p.tap('text=Play'); await p.waitForTimeout(300);
    await t('touchStart', [[200, 600, 1]]); await t('touchMove', [[260, 600, 1]]); await p.waitForTimeout(900); assert.ok(await p.$('.stick')); await shot(p, 'touch');
    await t('touchCancel', []); await p.waitForTimeout(80); assert.equal(await p.$('.stick'), null);
    await p.tap('#pause'); await p.tap('text=End match'); await p.tap('text=Airplane'); await p.tap('text=Set up'); await p.waitForTimeout(200); await shot(p, 'duo-setup');
    await p.tap('[data-act=flip]'); await p.tap('[data-act=duo-start]'); await p.waitForTimeout(200);
    await t('touchStart', [[100, 700, 1]]); await t('touchStart', [[100, 700, 1], [300, 150, 2]]); await t('touchMove', [[140, 700, 1], [260, 150, 2]]);
    await p.waitForTimeout(700); assert.equal((await p.$$('.stick')).length, 2); await shot(p, 'duo');
    await t('touchEnd', [[300, 150, 2]]); await p.waitForTimeout(100); const left = await p.$$('.stick'); assert.equal(left.length, 1, 'only one thumb lifted');
  },
  async offline() {
    const p = await open([390, 844]);
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500);
    await p.context().setOffline(true); await p.reload(); await p.waitForSelector('text=Play');
    const ms = await p.evaluate(() => performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd); console.log('  offline boot', Math.round(ms), 'ms'); assert.ok(ms < 1000);
    await p.click('text=Stickers'); await p.click('.sheet >> text=Back'); await p.click('text=Play'); await p.waitForTimeout(500); assert.ok(await p.isVisible('#h-pct'));
  },
  async saves() {
    const p = await open([1000, 700], {}, '{"version":2, oops'); await p.waitForSelector('text=/save was damaged/');
    await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
    await p.click('[aria-label="Next critter"]'); await p.waitForSelector('text=/out of saving space/', { timeout: 6000 }); assert.equal(await p.textContent('#hero-name'), 'Cat');
    await p.click('text=Settings'); await shot(p, 'settings'); await p.fill('#backup', 'nope'); await p.click('[data-act=backup-load]'); await p.waitForSelector('text=/nothing was changed/', { timeout: 8000 });
  },
  async unlocked() {
    const s = { version: 2, activeCreatureId: 'dragon', highScorePct: 61, progression: { trophies: 9000, league: 'legend', level: 62, ink: 2400 }, unlocks: { unlockedCreatures: ['dragon', 'fox', 'frog', 'unicorn', 'axolotl', 'owl'], themes: ['starry'] }, selected: { theme: 'starry' } };
    const p = await open([844, 390], { hasTouch: true }, JSON.stringify(s)); await p.waitForTimeout(700); await shot(p, 'landscape');
    for (const m of ['blitz', 'giant', 'shrink', 'crown']) {
      await p.click(`[data-v=${m}]`); await p.click('text=Play'); await p.waitForTimeout(700); assert.ok(await p.isVisible('#h-pct')); if (m === 'blitz') { assert.match(await p.textContent('#h-clock'), /0:5\d|1:00/); await shot(p, 'blitz'); }
      await p.keyboard.press('Escape'); await p.click('text=End match'); await p.waitForSelector('.menu');
    }
    await p.click('text=Stickers'); for (const t of ['style', 'arenas', 'badges']) { await p.click(`[data-v=${t}]`); await shot(p, t); }
  },
  async link() {
    const [a, b] = await Promise.all([open([420, 800]), open([420, 800])]);
    for (const p of [a, b]) { await p.click('text=Airplane'); await p.click('[data-v=link]'); }
    await a.click('[data-act=host]'); await a.waitForSelector('text=Step 1'); await a.waitForFunction(() => document.querySelector('#code').value); const offer = await a.inputValue('#code'); console.log('  offer', offer.length, 'chars'); await shot(a, 'offer');
    await b.click('[data-act=join]'); await b.waitForSelector('#code'); await b.fill('#code', 'junk'); await b.click('text=Use this code'); assert.ok(await b.isVisible('#err')); await b.fill('#code', offer); await b.click('text=Use this code');
    await b.waitForSelector('text=Show your code'); const answer = await b.inputValue('#code');
    await a.click('[data-act=host-scan]'); await a.fill('#code', answer); await a.click('text=Use this code');
    await Promise.all([a, b].map((p) => p.waitForSelector('#h-pct', { state: 'visible', timeout: 15000 })));
    await b.keyboard.down('ArrowRight'); await b.waitForTimeout(700); await b.keyboard.up('ArrowRight'); await b.keyboard.down('ArrowDown'); await b.waitForTimeout(600); await b.keyboard.up('ArrowDown');
    await b.keyboard.down('ArrowLeft'); await b.waitForTimeout(1200); await b.keyboard.up('ArrowLeft'); await b.waitForTimeout(500);
    const board = (p) => p.$$eval('#h-board li', (l) => l.map((x) => x.textContent.replace(/^\d+\. /, '')).sort().join('|')); console.log('  host ', await board(a), '\n  guest', await board(b)); await shot(a, 'host'); await shot(b, 'guest');
    assert.match(await b.textContent('#h-clock'), /2:5\d/);
    await a.keyboard.press('Escape'); await b.waitForSelector('text=Your friend paused'); await a.click('text=Keep playing'); await b.waitForFunction(() => !document.querySelector('.sheet'));
    await b.context().close(); await a.waitForSelector('text=/Looking for your friend/', { timeout: 9000 }); await a.waitForSelector('text=/bot took over/', { timeout: 9000 });
    assert.equal(await a.$('.sheet'), null); const t0 = await a.textContent('#h-clock'); await a.waitForTimeout(1500); assert.notEqual(await a.textContent('#h-clock'), t0, 'match carries on');
  },
};
/** A phone on an older build says hello without a version. */
tests.versions = async () => {
  const [a, b] = await Promise.all([open([420, 800]), open([420, 800])]);
  await b.evaluate(() => { const send = RTCDataChannel.prototype.send; RTCDataChannel.prototype.send = function (d) { send.call(this, typeof d === 'string' ? d.replace(/"v":\d+,/, '') : d); }; });
  for (const p of [a, b]) { await p.click('text=Airplane'); await p.click('[data-v=link]'); }
  await a.click('[data-act=host]'); await a.waitForFunction(() => document.querySelector('#code')?.value); const offer = await a.inputValue('#code');
  await b.click('[data-act=join]'); await b.fill('#code', offer); await b.click('text=Use this code'); await b.waitForSelector('text=Show your code'); const answer = await b.inputValue('#code');
  await a.click('[data-act=host-scan]'); await a.fill('#code', answer); await a.click('text=Use this code');
  await a.waitForSelector('text=/different versions of YumYum/'); assert.ok(await a.isVisible('[data-act=host]'));
};
/** Ghosts kept from before the rules changed stay listed, but can't be raced. */
tests.oldghost = async () => {
  const p = await open([420, 800], {}, JSON.stringify({ version: 2, multiplayer: { savedGhosts: [{ id: '1', name: 'Bunny', pct: 12, bytes: 'YUM.1.abc' }] } }));
  await p.click('text=Airplane'); await p.click('[data-v=ghosts]'); await p.waitForSelector('text=Made in an older version');
  assert.equal(await p.$('[data-act=ghost-race]'), null); assert.equal(await p.$('[data-act=ghost-share]'), null);
  await p.click('[data-act=ghost-scan]'); await p.fill('#code', 'YUM.1.abc'); await p.click('text=Use this code'); assert.match(await p.textContent('#err'), /older version/);
};
/** Outfits can be worn once earned, and locked styles say how to get them. */
tests.outfits = async () => {
  const p = await open([390, 844], {}, JSON.stringify({ version: 2, highScorePct: 12, feats: { boops: 7 } }));
  await p.click('text=Stickers'); await p.click('[data-v=style]'); assert.ok(await p.isVisible('#look'));
  const pixels = () => p.evaluate(() => document.querySelector('#look').toDataURL());
  await p.waitForTimeout(100); const viking = p.locator('[data-v="outfit:viking"]');
  assert.ok(await viking.isDisabled()); assert.match(await viking.textContent(), /Boop 10 critters in one match.*7 of 10/);
  assert.match(await p.textContent('[data-v="outfit:flower"]'), /12\.0% of 25%/);
  const zigzag = p.locator('[data-v="trail:zigzag"]'); assert.ok(await zigzag.isDisabled()); assert.match(await zigzag.textContent(), /Fox/);
  assert.match(await p.textContent('[data-v="trail:rainbow"]'), /\?\?\?/); await shot(p, 'style-tall');
  await p.click('[data-v="outfit:acorn"]'); assert.equal((await saved(p)).selected.outfit, 'acorn');
  await p.waitForTimeout(100); assert.ok((await pixels()).length > 5000);
  await p.locator('.opts').last().scrollIntoViewIfNeeded(); await p.waitForTimeout(100); assert.ok(await p.evaluate(() => { const r = document.querySelector('#look').getBoundingClientRect(), b = document.querySelector('.body').getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= b.bottom; }), 'preview stays in view'); await shot(p, 'style-scrolled');
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(200); await shot(p, 'style-wide');
  await p.click('.sheet >> text=Back'); await p.waitForTimeout(200); await shot(p, 'menu-outfit'); await p.click('text=Play'); await p.waitForTimeout(900); await shot(p, 'play-outfit');
};
/** Map size and players are chosen on the menu, remembered, and used by the match. */
tests.setup = async () => {
  const p = await open([390, 844], {}, JSON.stringify({ version: 2, gamesPlayed: 5, unlocks: { modes: ['giant'] } }));
  const size = p.locator('[data-v=size]'), players = p.locator('[data-v=players]');
  assert.match(await size.textContent(), /Medium/); assert.match(await players.textContent(), /Auto \(6\)/); await shot(p, 'setup');
  // By keyboard, so each press must leave the button focused for the next.
  await size.focus(); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); assert.match(await size.textContent(), /Small/); assert.match(await players.textContent(), /Auto \(4\)/);
  await players.click(); assert.match(await players.textContent(), /^Players4$/);
  await p.reload(); await p.waitForSelector('text=Play'); assert.match(await size.textContent(), /Small/); assert.match(await players.textContent(), /^Players4$/);
  await size.click(); await p.click('text=Play'); await p.waitForTimeout(400); assert.equal(await p.locator('#h-board li').count(), 4, 'four on the map, where Auto would show five'); await shot(p, 'small-map');
  await p.keyboard.press('Escape'); await p.click('text=End match'); await p.click('[data-v=giant]'); assert.ok(await p.locator('.setup .chip').first().isDisabled());
  for (const [w, h] of [[320, 568], [375, 667], [844, 390], [1100, 720]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(150); await shot(p, `setup-${w}`);
    const hit = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r('.side'), b = r('.nav'), c = r('.stats'), l = r('.logo'); return { nav: a.bottom <= b.top + 1, stats: l.top >= c.bottom - 6, y: [c.bottom, l.top, a.bottom, b.top] }; });
    assert.ok(hit.nav && hit.stats, `menu overlaps at ${w}x${h}: ${hit.y}`);
  }
};
/** Keys can be spent in the cabinet, and turn up during a solo match. */
tests.keys = async () => {
  const p = await open([390, 844], {}, JSON.stringify({ version: 2, gamesPlayed: 5, progression: { keys: 4 }, unlocks: { modes: ['blitz'] }, settings: { mapSize: 'large', players: 4 } }));
  await p.click('text=Stickers'); await p.click('[data-act=tab][data-v=keys]'); assert.match(await p.textContent('.body'), /You have 4 keys/);
  const row = (id) => p.locator(`[data-reward=${id}]`); assert.match(await row('phoenix').textContent(), /10 more to go/);
  for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 844 }); const b = await p.locator('[data-act=tab][data-v=keys]').boundingBox(); assert.ok(b.x + b.width <= w - 8, `Keys tab hidden at ${w}`); } assert.ok(await row('phoenix').locator('button').isDisabled()); await shot(p, 'keys');
  await row('comet').locator('button').click(); assert.match(await p.textContent('.body'), /You have 1 key(?!s)/); assert.match(await row('comet').textContent(), /Yours/); assert.match(await row('phoenix').textContent(), /13 more to go/);
  await p.click('[data-act=tab][data-v=style]'); await p.click('[data-v="trail:comet"]'); assert.equal(await p.getAttribute('[data-v="trail:comet"]', 'aria-pressed'), 'true');
  const save = await p.evaluate(() => JSON.parse(localStorage.getItem('yumyum_save_v2'))); assert.equal(save.progression.keys, 1); assert.equal(save.selected.trail, 'comet');
  await p.click('.sheet header button'); await p.click('[data-v=blitz]');
  // Circling blind sometimes ends in a boop, so carry on with "Keep going", as a player would.
  const circle = () => p.evaluate(() => {
    const keys = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], send = (type, n) => document.body.dispatchEvent(new KeyboardEvent(type, { code: keys[n % 4], bubbles: true }));
    let n = 0, last = performance.now(), spent = 0;
    send('keydown', 0);
    const turn = (now) => { spent += Math.min(50, now - last); last = now; if (spent > 340) { spent = 0; send('keyup', n); send('keydown', ++n); } if (document.querySelector('#primary')) send('keyup', n); else requestAnimationFrame(turn); };
    requestAnimationFrame(turn);
  });
  await p.click('text=Play');
  for (let go = 0; ; go++) {
    await circle();
    if (await Promise.race([p.waitForSelector('text=A key has appeared', { timeout: 60000 }).then(() => true), p.waitForSelector('#primary', { timeout: 60000 }).then(() => false)])) break;
    assert.ok(go < 8, 'no key message in three matches with two comebacks each');
    await p.click(await p.locator('[data-act=revive]').count() ? '[data-act=revive]' : 'text=Play again');
  }
  await p.waitForTimeout(300); await shot(p, 'key-match');
};
const only = process.argv[3];
/** Films a QR code at 30% brightness, slightly turned, and lets the game's own scanner read it. */
tests.camera = async () => {
  const p = await open([900, 900]);
  await p.click('text=Play'); await crash(p); await p.click('text=Share as a ghost'); const code = await p.inputValue('#code');
  const luma = await p.evaluate(() => { const c = document.createElement('canvas'), q = document.querySelector('#qr'); c.width = c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#777'; x.fillRect(0, 0, 720, 720); x.translate(360, 360); x.rotate(0.12); x.drawImage(q, -290, -290, 580, 580); return [...x.getImageData(0, 0, 720, 720).data].filter((_, i) => i % 4 === 0).map((v) => 16 + v * 0.3 * 0.86); });
  const file = `${tmpdir()}/yumyum-cam-${process.pid}.y4m`, frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(luma), Buffer.alloc(720 * 720 / 2, 128)]);
  writeFileSync(file, Buffer.concat([Buffer.from('YUV4MPEG2 W720 H720 F10:1 Ip A1:1 C420mpeg2\n'), frame, frame]));
  const b2 = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`] });
  try {
    const q = await b2.newPage(); await q.goto(URL_); await q.click('text=Airplane'); await q.click('[data-v=ghosts]'); await q.click('[data-act=ghost-scan]');
    await q.waitForSelector('#h-race', { state: 'attached', timeout: 12000 }); console.log('  camera read a', code.length, 'character code');
  } finally { await b2.close(); rmSync(file); }
};
/** A new build must wait for a tap on the menu banner. */
tests.update = async () => {
  const dir = mkdtempSync(`${tmpdir()}/yumyum-`); cpSync('dist', dir, { recursive: true });
  const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
  const srv = createServer((rq, rs) => { const f = rq.url === '/' ? '/index.html' : rq.url.split('?')[0]; try { const d = readFileSync(dir + f); rs.writeHead(200, { 'content-type': types[f.split('.').pop()] ?? 'text/plain' }); rs.end(d); } catch { rs.writeHead(404); rs.end(); } }).listen(4198);
  try {
    const p = await (await browser.newContext()).newPage(); await p.goto('http://localhost:4198/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400);
    writeFileSync(`${dir}/sw.js`, readFileSync(`${dir}/sw.js`, 'utf8').replace(/yumyum-v1-\w+/, 'yumyum-v1-next'));
    await p.reload(); await p.waitForSelector('[data-act=update]', { timeout: 9000 });
    await Promise.all([p.waitForNavigation(), p.click('[data-act=update]')]); await p.waitForSelector('text=Play');
    assert.deepEqual(await p.evaluate(() => caches.keys()), ['yumyum-v1-next']); assert.equal(await p.$('[data-act=update]'), null);
  } finally { srv.close(); srv.closeAllConnections(); rmSync(dir, { recursive: true }); }
};
const queue = Object.entries(tests).filter(([n]) => !only || only.split(',').includes(n)), res = [];
// Three flows at a time keeps memory use modest.
await Promise.all([1, 2, 3].map(async () => {
  for (let t = queue.shift(); t; t = queue.shift()) {
    try { await t[1](); console.log('ok  ', t[0]); res.push(true); } catch (e) { console.log('FAIL', t[0], e.stack.split('\n').slice(0, 9).join('\n')); res.push(false); }
  }
}));
if (errors.length) console.log('PAGE ERRORS', [...new Set(errors)].join('\n'));
await browser.close(); await server.close?.(); server.httpServer.close();
process.exit(res.every(Boolean) && !errors.length ? 0 : 1);
