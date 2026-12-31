import { CONFIG } from '../game/config';
import { LEAGUE_IDS, MAP_SIZES, MODES, PLAYER_COUNTS, botsForSeed } from '../game/engine';
import type { GameModeId, SaveDataV2 } from '../game/types';
import { LEAGUES, leagueFor, prestige, xpToNext, type Rewards } from '../meta/progression';
import { clockFrozen, questInfo } from '../meta/quests';
import { isOldChallenge } from '../ghosts/replay';
import { ACHIEVEMENTS, THEMES } from '../meta/unlocks';
import { OUTFITS, type Outfit, type OutfitId } from '../meta/outfits';
import { REWARDS, ownsReward, type Reward } from '../meta/cabinet';
import { PALETTE, ROSTER, critter, drawCritter, shade, type Critter } from './creatures';
import { drawKey, shapePath, strokeRibbon } from './renderer';
import { CHARACTERS, ITEM_MATCHES, ownsCharacter, ownsItem } from '../meta/characters';
import { FACE_PARTS, cleanFace, faceParts, withPart, type FacePart } from '../meta/faces';
import { BACKDROPS, OPTION_NAMES, faceSprite } from './faces';
import { esc, keyCount } from './hud';

/* Pure HTML builders. Clicks are handled in app.ts through data-act and data-v. */
const btn = (act: string, label: string, cls = '', v = '', extra = ''): string => `<button class="btn ${cls}" data-act="${act}" data-v="${esc(v)}" ${extra}>${label}</button>`;
const pressed = (on: boolean): string => `aria-pressed="${on}"`;
export const ink = (n: number): string => `<span class="stat"><i class="gem"></i><b>${n.toLocaleString()}</b> Ink</span>`;
export const sheet = (title: string, body: string, back = 'menu', tabs = ''): string =>
  `<div class="dim"><section class="sheet" role="dialog" aria-label="${esc(title)}"><header><h2>${title}</h2>${back ? btn('go', 'Back', '', back) : ''}</header>${tabs}<div class="body">${body}</div></section></div>`;

const LETTERS: [string, string, string, number, number][] = [['Y', '#FF9E91', '#D9675B', -7, 0], ['u', '#FFC46B', '#D68F2E', 4, 4], ['m', '#7FD6B4', '#43A580', -3, 0], ['Y', '#8CC9F7', '#4A93CC', 6, -3], ['u', '#C3A4F5', '#8A67C9', -5, 4], ['m', '#FF93B8', '#D25A85', 5, 0]];
const logo = `<h1 class="logo" aria-label="YumYum">${LETTERS.map(([l, c, d, r, y]) => `<span aria-hidden="true" style="--c:${c};--d:${d};--r:${r}deg;--y:${y}%">${l}</span>`).join('')}</h1>`;

const facePic = (face: string, size: number, extra = ''): string => `<canvas data-face="${face}" width="${size}" height="${size}" ${extra}></canvas>`;
/** Shows a player's face and name. Tapping it opens the face maker. */
function meButton(s: SaveDataV2, who: 1 | 2, blank = 'Add your name'): string {
  const p = s.profile, name = who === 1 ? p.name : p.name2;
  return `<button class="who" data-act="edit-face" data-v="${who}" aria-label="${esc(name || blank)}. Change name and avatar">${facePic(who === 1 ? p.face : p.face2, 96, 'aria-hidden="true"')}<b${who === 1 ? ' id="me-name"' : ''}>${esc(name || blank)}</b></button>`;
}

export type FaceTab = FacePart;
const FACE_TABS: Record<FaceTab, string> = { character: 'Who', item: 'Items', eyes: 'Eyes', mouth: 'Mouth', background: 'Colour' };
export function faceScreen(s: SaveDataV2, tab: FaceTab, who: 1 | 2, back: string): string {
  const p = s.profile, face = who === 1 ? p.face : p.face2, parts = faceParts(face), me = CHARACTERS[parts[0]], n = s.plays[me.id];
  const on = (i: number): string => pressed(parts[FACE_PARTS.indexOf(tab)] === i);
  /** A choice with a name under it. `need` says how to unlock it, or is blank once it is owned. */
  const named = (name: string, i: number, need: string): string => `<button class="card" data-act="face" data-v="${tab}:${i}" ${on(i)} ${need ? 'disabled' : ''}>${facePic(withPart(face, tab, i), 172, 'aria-hidden="true"')}<b>${name}</b>${need ? `<small>${need}</small>` : ''}</button>`;
  const options = tab === 'character' ? `<div class="faces named">${CHARACTERS.map((c, i) => named(c.name, i, ownsCharacter(s, i) ? '' : `Level ${c.level}`)).join('')}</div>`
    : tab === 'item' ? `<p class="note">Finish matches with ${me.name} as your picture to unlock these.</p><div class="faces named">${['None', ...me.items].map((name, i) => named(name, i, ownsItem(s, parts[0], i) ? '' : `${Math.min(n, ITEM_MATCHES[i - 1])} of ${ITEM_MATCHES[i - 1]}`)).join('')}</div>`
    : tab === 'background' ? `<div class="opts">${BACKDROPS.map(([name, colour], i) => `<button class="dot" style="--c:${colour}" aria-label="Background: ${name}" data-act="face" data-v="${tab}:${i}" ${on(i)}></button>`).join('')}</div>`
    : `<div class="faces">${OPTION_NAMES[tab].map((name, i) => `<button class="card" aria-label="${name}" data-act="face" data-v="${tab}:${i}" ${on(i)}>${facePic(withPart(face, tab, i), 172)}</button>`).join('')}</div>`;
  return sheet(who === 1 ? 'Your avatar' : 'Player 2’s avatar', `<div class="try"><div class="mug">${facePic(face, 330, `id="face" role="img" aria-label="${me.name}"`)}
      <div><label for="name"><b>Name</b></label><input type="text" id="name" data-who="${who}" value="${esc(who === 1 ? p.name : p.name2)}" placeholder="${who === 1 ? critter(s.activeCreatureId).name : 'Player 2'}" maxlength="24" autocomplete="off" spellcheck="false" enterkeyhint="done"></div></div>
    <div class="picks"><div class="tabs flush">${(Object.keys(FACE_TABS) as FaceTab[]).map((t) => `<button class="chip" data-act="face-tab" data-v="${t}" ${pressed(t === tab)}>${FACE_TABS[t]}</button>`).join('')}</div>${options}
    <div class="row">${btn('face-random', 'Surprise me', 'lav')}${btn('go', 'Done', 'go', back)}</div></div></div>`, back);
}

export function menuScreen(s: SaveDataV2, mode: GameModeId, update: boolean): string {
  const p = s.progression, l = LEAGUES[leagueFor(p.trophies)], next = LEAGUES[leagueFor(p.trophies) + 1] as typeof l | undefined, stars = prestige(p.level);
  return `<div class="menu"><div class="stats">
      <span class="stat"><b>Level ${p.level}${stars ? ` · Prestige ${stars}` : ''}</b><span class="bar"><i style="width:${p.xp / xpToNext(p.level) * 100}%"></i></span></span>
      <span class="stat"><i class="medal" style="background:${l.id === 'paper' ? '#c9b8a8' : l.color}"></i><b>${l.name}</b>${p.trophies}${next ? ` / ${next.at}` : ''}</span>${ink(p.ink)}</div>
    <div class="hero">${logo}
      <div class="pick"><div class="picker">${btn('critter', '‹', 'round', '-1', 'aria-label="Previous critter"')}<canvas id="hero" width="340" height="340"></canvas>${btn('critter', '›', 'round', '1', 'aria-label="Next critter"')}</div>
      <div class="whose"><p class="name" id="hero-name">${critter(s.activeCreatureId).name}</p>${meButton(s, 1)}</div></div>
      <div class="side">${btn('play', 'Play', 'go')}
      <div class="modes">${(Object.keys(MODES) as GameModeId[]).map((m) => { const open = s.unlocks.modes.includes(m); return `<button class="chip" data-act="mode" data-v="${m}" ${pressed(m === mode)} ${open ? '' : 'disabled'}>${MODES[m].name}${open ? '' : `<small>${LEAGUES[LEAGUE_IDS.indexOf(MODES[m].league)].name} League</small>`}</button>`; }).join('')}</div>
      <div class="setup">${mode === 'giant' ? '<button class="chip" disabled>Map<small>Giant</small></button>' : `<button class="chip" data-act="setup-next" data-v="size">Map<small>${cap(s.settings.mapSize)}</small></button>`}
        ${mode === 'battle' ? `<button class="chip" disabled>Players<small>${CONFIG.BATTLE_PLAYERS}</small></button>` : `<button class="chip" data-act="setup-next" data-v="players">Players<small>${s.settings.players || `Auto (${botsForSeed(leagueFor(p.trophies), mode, 0, s.settings.mapSize).length + 1})`}</small></button>`}</div>
      <p class="blurb">${MODES[mode].blurb}</p></div></div>
    <div>${update ? `<div class="row update">${btn('update', 'Update ready. Tap to reload', 'butter')}</div>` : ''}
    <nav class="nav">${btn('edit-face', 'Avatar', 'butter', '1')}${btn('go', 'Stickers', 'berry', 'book')}${btn('go', 'Quests', 'mint', 'quests')}${btn('go', 'Airplane', 'sky', 'air')}${btn('go', 'Settings', 'lav', 'settings')}</nav></div></div>`;
}

const cap = (v: string): string => v[0].toUpperCase() + v.slice(1);
export type BookTab = 'critters' | 'style' | 'arenas' | 'badges' | 'keys';
const STYLE_NAMES: Record<string, string> = { dots: 'Dots', washi: 'Washi tape', ticks: 'Ticks', zigzag: 'Zigzag', stitch: 'Stitches', dash: 'Feather dash', confetti: 'Confetti', puffs: 'Puffs', glow: 'Glow', rainbow: 'Rainbow' };
const nice = (id: string): string => STYLE_NAMES[id] ?? cap(id);
type StyleKey = 'skin' | 'pattern' | 'trail' | 'fx';
const GIVES: Record<StyleKey, (c: Critter) => string> = { skin: (c) => c.color, pattern: (c) => c.pattern, trail: (c) => c.trail, fx: (c) => c.fx };
/** Names the first critter that brings a style, without giving away a Secret one. */
function bringer(key: StyleKey, v: string): string {
  const from = ROSTER.filter((c) => GIVES[key](c) === v);
  return from.find((c) => c.tier !== 'Secret')?.name ?? '???';
}
/** The best attempt so far, rounded down so a near miss never looks finished. */
function progress(s: SaveDataV2, o: Outfit): string {
  if (!o.feat) return '';
  const best = s.feats[o.feat], percent = o.feat === 'pct' || o.feat === 'loop';
  return percent ? `${(Math.floor(best * 10) / 10).toFixed(1)}% of ${o.target}%` : `${Math.floor(best)} of ${o.target}`;
}
const ARENA_COLORS: Record<string, string> = { meadow: '#BFE8D4,#FAF6EE', candy: '#FFCFE0,#FFF7F2', starry: '#8C82C9,#F4F0FA', beach: '#96DCEB,#FBF1DD', moonlit: '#4F6C96,#E9EFF7' };
const swatch = (id: string): string => { const [sky, floor] = ARENA_COLORS[id].split(','); return `<div class="swatch" style="background:radial-gradient(circle at 50% 110%,${floor} 62%,#fff 63% 68%,${sky} 69%)"></div>`; };

function cabinet(s: SaveDataV2): string {
  const have = s.progression.keys, done = REWARDS.every((r) => ownsReward(s, r));
  const row = (r: Reward): string => {
    const own = ownsReward(s, r), short = r.keys - have;
    const art = r.kind === 'theme' ? swatch(r.id) : `<canvas data-prize="${r.id}" width="172" height="172"></canvas>`;
    const end = own ? '<b>Yours</b>' : btn('buy-reward', short > 0 ? `${short} more to go` : 'Unlock', 'butter', r.id, short > 0 ? 'disabled' : '');
    return `<div class="quest prize ${own ? 'done' : ''}" data-reward="${r.id}">${art}<div><b>${r.name}</b><small>${keyCount(r.keys)}</small></div>${end}</div>`;
  };
  return `<div class="line"><div><b>You have ${keyCount(have)}</b><small>${done ? `The cabinet is empty. Each new key becomes ${CONFIG.INK_PER_SPARE_KEY} Ink.` : 'Gold keys turn up in matches from the main menu. Close a loop around one to win it.'}</small></div></div>${REWARDS.map(row).join('')}`;
}
export function bookScreen(s: SaveDataV2, tab: BookTab): string {
  const u = s.unlocks, names: Record<BookTab, string> = { critters: 'Critters', style: 'Style', arenas: 'Arenas', badges: 'Badges', keys: 'Keys' };
  const tabs = `<div class="tabs">${(Object.keys(names) as BookTab[]).map((t) => `<button class="chip" data-act="tab" data-v="${t}" ${pressed(t === tab)}>${names[t]}</button>`).join('')}</div>`;
  let body: string;
  if (tab === 'critters') {
    body = `<div class="line"><div>${ROSTER.filter((c) => u.unlockedCreatures.includes(c.id)).length} of ${ROSTER.length} found</div>${ink(s.progression.ink)}</div><div class="album">${ROSTER.map((c) => {
      const own = u.unlockedCreatures.includes(c.id), art = `<canvas data-critter="${c.id}" data-own="${own ? 1 : ''}" width="172" height="172"></canvas>`;
      return own ? `<button class="card" style="--c:${c.color}" data-act="pick" data-v="${c.id}" ${pressed(c.id === s.activeCreatureId)}>${art}<b>${c.name}</b><small>${c.tier}</small></button>`
        : `<div class="card locked">${art}<b>${c.tier === 'Secret' ? '???' : c.name}</b><small>${c.ink ? c.tier : c.how}</small>${c.ink ? btn('buy', `${c.ink} Ink`, 'butter', c.id, s.progression.ink < c.ink ? 'disabled' : '') : ''}</div>`;
    }).join('')}</div>`;
  } else if (tab === 'style') {
    const group = (label: string, key: StyleKey, own: string[]): string => {
      const opt = (v: string): string => (key === 'skin'
        ? `<button class="dot" style="--c:${v}" aria-label="Colour ${v}" data-act="style" data-v="skin:${v}" ${pressed(s.selected.skin === v)}></button>`
        : `<button class="chip" data-act="style" data-v="${key}:${v}" ${pressed(s.selected[key] === v)}>${nice(v)}</button>`);
      const shut = [...new Set(ROSTER.map(GIVES[key]))].filter((v) => !own.includes(v)).map((v) =>
        `<button class="chip shut" data-v="${key}:${v}" disabled>${key === 'skin' ? `<i class="dab" style="--c:${v}"></i>` : nice(v)}<small>${bringer(key, v)}</small></button>`);
      shut.push(...REWARDS.filter((r) => r.kind === key && !own.includes(r.id)).map((r) => `<button class="chip shut" data-v="${key}:${r.id}" disabled>${nice(r.id)}<small>${r.keys} keys</small></button>`));
      return `<div><b>${label}</b><div class="opts"><button class="chip" data-act="style" data-v="${key}:auto" ${pressed(s.selected[key] === 'auto')}>Match critter</button>${own.map(opt).join('')}${shut.join('')}</div></div>`;
    };
    const outfits = `<div><b>Outfit</b><div class="opts"><button class="chip" data-act="style" data-v="outfit:none" ${pressed(s.selected.outfit === 'none')}>None</button>${OUTFITS.map((o) => (u.outfits.includes(o.id)
      ? `<button class="chip" data-act="style" data-v="outfit:${o.id}" ${pressed(s.selected.outfit === o.id)}>${o.name}</button>`
      : `<button class="chip shut" data-v="outfit:${o.id}" disabled>${o.name}<small>${o.how}</small><small><b>${progress(s, o)}</b></small></button>`)).join('')}</div></div>`;
    body = `<div class="try"><canvas id="look" width="680" height="330" role="img" aria-label="Your critter with these choices"></canvas><div class="picks">${outfits}${group('Colour', 'skin', u.skins)}${group('Turf pattern', 'pattern', u.patterns)}${group('Ribbon', 'trail', u.trails)}${group('Burst', 'fx', u.victoryFx)}<p>Outfits are earned in matches from the main menu. Keys open a few extras, and new critters bring the rest. Mix them however you like.</p></div></div>`;
  } else if (tab === 'keys') body = cabinet(s);
  else if (tab === 'arenas') {
    body = `<div class="album">${THEMES.map((t) => {
      const own = u.themes.includes(t.id), art = swatch(t.id);
      return own ? `<button class="card" data-act="theme" data-v="${t.id}" ${pressed(s.selected.theme === t.id)}>${art}<b>${t.name}</b></button>` : `<div class="card locked">${art}<b>${t.name}</b><small>${t.ink ? '' : t.how}</small>${t.ink ? btn('buy-theme', `${t.ink} Ink`, 'butter', t.id, s.progression.ink < t.ink ? 'disabled' : '') : ''}</div>`;
    }).join('')}</div>`;
  } else {
    const fastest = ([['Small', s.fastest.small], ['Medium', s.fastest.medium], ['Large', s.bestTimeTo100Sec]] as const).map(([size, t]) => (t ? `<span class="stat">Fastest 100%, ${size} <b>${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}</b></span>` : '')).join('');
    body = `<div class="gains"><span class="stat">Best turf <b>${s.highScorePct.toFixed(1)}%</b></span><span class="stat">Best score <b>${s.highScorePoints.toLocaleString()}</b></span><span class="stat">Boops <b>${s.totalKills}</b></span>${fastest}</div>
      ${ACHIEVEMENTS.map((a) => { const got = u.achievements.includes(a.id); return `<div class="quest ${got ? 'done' : ''}"><div class="line"><div><b>${a.name}</b><small>${a.how}</small></div>${got ? '<b>Earned</b>' : ''}</div></div>`; }).join('')}`;
  }
  return sheet('Sticker Book', body, 'menu', tabs);
}

export function questScreen(s: SaveDataV2, now: number): string {
  const k = s.streak;
  return sheet('Daily quests', `${clockFrozen(s, now) ? '<p class="note">This device’s clock has gone backwards, so quests are paused. Your streak is safe and picks up again once the clock catches up.</p>' : ''}
    <div class="gains"><span class="stat">Streak <b>${k.currentDays} ${k.currentDays === 1 ? 'day' : 'days'}</b></span><span class="stat">Best <b>${k.bestDays}</b></span></div>
    <p class="mid">${k.firstMatchBonusClaimed ? 'You’ve played today. Come back tomorrow to grow your streak.' : 'Play one match today for +50 Ink and to grow your streak.'}</p>
    ${k.quests.map((q) => { const i = questInfo(q.id); return i ? `<div class="quest ${q.claimed ? 'done' : ''}"><div class="line"><div><b>${i.name}</b><small>${i.text}</small></div><b>${q.claimed ? 'Done!' : `+${i.ink} Ink`}</b></div><div class="bar"><i style="width:${Math.min(100, q.value / q.target * 100)}%"></i></div></div>` : ''; }).join('')}
    <p class="mid">Quests count in matches you play from the main menu.</p>`);
}

const toggle = (label: string, note: string, act: string, on: boolean): string =>
  `<div class="line"><div>${label}<small>${note}</small></div><button class="switch" role="switch" aria-checked="${on}" aria-label="${label}" data-act="${act}"></button></div>`;
const choice = (label: string, act: string, opts: [string, string][], cur: string): string =>
  `<div><b>${label}</b><div class="opts">${opts.map(([v, n]) => `<button class="chip" data-act="${act}" data-v="${v}" ${pressed(v === cur)}>${n}</button>`).join('')}</div></div>`;

export function settingsScreen(s: SaveDataV2): string {
  const t = s.settings;
  return sheet('Settings', `${toggle('Sound', 'Paper, pops and chimes', 'sound', t.soundOn)}${toggle('Gentle hum', 'Soft background tones', 'hum', t.ambientOn)}
    ${toggle('Bold patterns', 'Marks every turf with a strong pattern, so colours are easier to tell apart', 'patterns', t.patternMode)}
    ${choice('Touch steering', 'control', [['joystick', 'Joystick'], ['drag', 'Follow my finger']], t.controlMode)}
    <div class="line"><div>Game version<small>Get the newest version now. Your progress is kept.</small></div>${btn('force-update', 'Force update', 'mint')}</div>
    <div><b>Back up progress</b><p>Copy this code somewhere safe, or paste one here to restore it.</p></div>
    <textarea id="backup" rows="3" spellcheck="false" aria-label="Backup code">${esc(JSON.stringify(s))}</textarea>
    <div class="row">${btn('backup-copy', 'Copy', 'mint')}${btn('backup-file', 'Save file', 'sky')}${btn('backup-open', 'Open file', 'sky')}${btn('backup-load', 'Restore', 'berry')}</div><input type="file" id="backup-in" accept=".json,application/json" hidden>`);
}

export interface AirOptions { mode: 'classic' | 'blitz'; flip: boolean; split: boolean; p2: string; }
export function airScreen(): string {
  const card = (title: string, text: string, label: string, v: string, cls: string): string => `<div class="quest"><div class="line"><div><b>${title}</b><small>${text}</small></div>${btn('go', label, cls, v)}</div></div>`;
  return sheet('Airplane mode', `<p>Play together with no internet at all.</p>
    ${card('Two players, one screen', 'Share a phone, tablet or keyboard', 'Set up', 'duo', 'mint')}
    ${card('Ghost duel', 'Race a recording of someone’s best run', 'Open', 'ghosts', 'lav')}
    ${card('Two phones', 'Connect over the same Wi-Fi or hotspot by scanning codes', 'Connect', 'link', 'sky')}
    <p class="mid">These matches earn up to 100 Ink each, and no trophies.</p>`);
}
const playOptions = (s: SaveDataV2, o: AirOptions): string => choice('Match', 'air-mode', [['classic', 'Classic, 3 minutes'], ['blitz', 'Blitz, 1 minute']], o.mode) + choice('Bots', 'difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], s.settings.difficulty)
  + choice('Map', 'map-size', MAP_SIZES.map((v) => [v, cap(v)]), s.settings.mapSize) + choice('Players, counting both of you', 'players', PLAYER_COUNTS.map((n) => [String(n), n ? String(n) : 'Auto']), String(s.settings.players));
export function duoScreen(s: SaveDataV2, o: AirOptions): string {
  return sheet('Two players, one screen', `<div class="row"><div class="seat"><div class="card" style="--c:${critter(s.activeCreatureId).color}"><canvas data-critter="${s.activeCreatureId}" data-own="1" width="172" height="172"></canvas><b>Player 1</b><small>W A S D, or the ${innerHeight > innerWidth ? 'bottom' : 'left'} half</small></div>${meButton(s, 1, 'Player 1')}</div>
    <div class="seat"><button class="card" style="--c:${critter(o.p2).color}" data-act="p2"><canvas data-critter="${o.p2}" data-own="1" width="172" height="172"></canvas><b>Player 2</b><small>Arrow keys, or the ${innerHeight > innerWidth ? 'top' : 'right'} half. Tap to change</small></button>${meButton(s, 2, 'Player 2')}</div></div>
    ${playOptions(s, o)}${toggle('Face to face', 'Turns player 2’s score around for a tablet flat on a table', 'flip', o.flip)}${toggle('Split screen when apart', 'Gives each player a view when you wander far from each other', 'split', o.split)}
    <div class="row">${btn('duo-start', 'Start', 'go')}</div><p class="mid">Wins so far: player 1 has won ${s.multiplayer.local2pWins} of ${s.multiplayer.local2pMatches}.</p>`, 'air');
}
export function ghostScreen(s: SaveDataV2): string {
  return sheet('Ghost duel', `<p>Finish a match from the main menu, then choose <b>Share as a ghost</b>. A friend can race it on their own device.</p>
    ${s.multiplayer.savedGhosts.map((g, i) => `<div class="quest"><div class="line"><div><b>${esc(g.name)}</b><small>${isOldChallenge(g.bytes) ? 'Made in an older version' : `${g.pct.toFixed(1)}% of the arena`}</small></div>${isOldChallenge(g.bytes) ? '' : btn('ghost-share', 'Share', '', String(i)) + btn('ghost-race', 'Race', 'mint', String(i))}</div></div>`).join('') || '<p class="note">No saved ghosts yet.</p>'}
    <div><b>Got a challenge code?</b></div><textarea id="code" rows="3" spellcheck="false" placeholder="Paste it here" aria-label="Challenge code"></textarea>
    <div class="row">${btn('ghost-code', 'Race this code', 'mint')}${btn('ghost-scan', 'Scan a QR code', 'sky')}</div><p class="note" id="err" hidden></p>`, 'air');
}
export function shareScreen(code: string, saved: boolean): string {
  return sheet('Share this ghost', `<p>Your friend opens Airplane, then Ghost duel, and scans this or pastes the code.</p><canvas class="qr big" id="qr"></canvas>
    <textarea id="code" rows="3" readonly aria-label="Challenge code">${esc(code)}</textarea><div class="row">${btn('copy-code', 'Copy code', 'mint')}${saved ? '' : btn('ghost-save', 'Keep in my ghosts', 'lav')}</div>`, 'ghosts');
}
export function linkScreen(s: SaveDataV2, o: AirOptions): string {
  return sheet('Two phones', `<p>Put both phones on the same Wi-Fi, or have one join the other’s hotspot. The internet isn’t needed.</p>${playOptions(s, o)}
    <div class="row">${btn('host', 'Start a match', 'go')}${btn('join', 'Join a match', 'go sky')}</div><p class="mid">One phone starts, the other joins. The starter’s match settings are used.</p><p class="note" id="err" hidden></p>`, 'air');
}
export function signalScreen(title: string, text: string, next: string): string {
  return sheet(title, `<p>${text}</p><canvas class="qr" id="qr"></canvas><textarea id="code" rows="2" readonly aria-label="Connection code"></textarea>
    <div class="row">${btn('copy-code', 'Copy code')}${next ? btn(next, 'They’ve scanned it. Next', 'mint') : ''}</div>`, 'link');
}
export function scanScreen(title: string, text: string, back: string): string {
  return sheet(title, `<p>${text}</p><video class="cam" id="cam" muted playsinline></video><p class="note" id="err" hidden></p>
    <div><b>No camera?</b> Paste the code instead.</div><textarea id="code" rows="2" spellcheck="false" placeholder="Paste it here" aria-label="Code"></textarea><div class="row">${btn('scan-paste', 'Use this code', 'mint')}</div>`, back);
}

/** `mine` means the player holding this device won. On a shared screen, that says nothing. */
export const versusTitle = (draw: boolean, shared: boolean, mine: boolean, winner: string): string =>
  draw ? 'It’s a tie!' : mine && !shared ? 'You win!' : `${winner} wins!`;
const PLACES = ['First', 'Second', 'Third', 'Fourth'];
export const battleTitle = (place: number, clear: boolean, last: boolean): string =>
  place > 1 ? `${PLACES[place - 1]} place` : clear ? 'You claimed it all!' : last ? 'Last one standing!' : 'First place!';
/** One critter's line in a Battle's results. */
export interface PlaceInfo { name: string; face: string; ring: string; pct: number; boops: number; note: string; me: boolean; }
const placeRow = (p: PlaceInfo, i: number): string => `<li${p.me ? ' class="me"' : ''}><b>${['1st', '2nd', '3rd', '4th'][i]}</b>${facePic(p.face, 132, `data-ring="${p.ring}" aria-hidden="true"`)}
    <div><b>${esc(p.name)}</b><small>${p.boops} ${p.boops === 1 ? 'boop' : 'boops'} · ${esc(p.note)}</small></div><span class="pct">${p.pct.toFixed(1)}%</span></li>`;
export interface EndInfo { title: string; pct: number; score: number; sub: string; rewards: Rewards | null; keys?: number; keepGoing: number; share: boolean; again: string; faces: { face: string; ring: string; name?: string }[]; /** Battle lists everyone in order instead of one big score. */ places?: PlaceInfo[]; }
export function endScreen(e: EndInfo): string {
  const r = e.rewards;
  return `<div class="dim"><section class="sheet" style="max-width:480px" role="dialog" aria-label="${esc(e.title)}"><div class="body" style="padding-top:24px">
    ${e.places ? '' : `<div class="row winners">${e.faces.map((f) => `<div class="mid">${facePic(f.face, 210, `class="won" data-ring="${f.ring}" aria-hidden="true"`)}${f.name ? `<b>${esc(f.name)}</b>` : ''}</div>`).join('')}</div>`}
    <h2 class="mid result">${esc(e.title)}</h2>${e.places ? `<ol class="places">${e.places.map(placeRow).join('')}</ol>` : `<p class="big">${e.pct.toFixed(1)}%</p>`}<p class="mid">${esc(e.sub)}</p>
    ${r ? `<div class="gains"><span class="stat"><i class="gem"></i><b>+${r.ink}</b> Ink</span><span class="stat"><b>+${r.xp}</b> XP</span>${r.trophies ? `<span class="stat"><i class="medal" style="background:#f2b53c"></i><b>${r.trophies > 0 ? '+' : ''}${r.trophies}</b></span>` : ''}${e.keys ? `<span class="stat"><canvas data-prize="key" width="44" height="44"></canvas><b>+${keyCount(e.keys)}</b></span>` : ''}</div>
    <div class="pay">${r.lines.map(([l, n]) => `<span>${l} +${n}</span>`).join('')}</div>` : ''}
    <div class="row">${btn('again', e.again, 'go', '', 'id="primary"')}</div>
    <div class="row">${e.keepGoing ? btn('revive', `Keep going (${e.keepGoing} left)`, 'mint') : ''}${e.share ? btn('share', 'Share as a ghost', 'lav') : ''}${btn('quit', 'Menu')}</div></div></section></div>`;
}
export const pauseScreen = (note = ''): string => `<div class="dim"><section class="sheet" style="max-width:380px" role="dialog" aria-label="Paused"><div class="body" style="padding-top:24px">
  <h2 class="mid" style="font-size:30px;font-weight:900">${note || 'Paused'}</h2>${note ? '' : `<div class="row">${btn('resume', 'Keep playing', 'go', '', 'id="primary"')}</div><div class="row">${btn('quit', 'End match')}</div>`}</div></section></div>`;

/** Paints the Key Cabinet's pictures, and the key itself. */
export function paintPrizes(root: HTMLElement): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-prize]').forEach((el) => {
    const c = el.getContext('2d')!, id = el.dataset.prize!, S = el.width;
    const pal = (who: string, outfit?: OutfitId): void => { c.translate(S / 2, S * 0.56); drawCritter(c, critter(who), S * 0.29, { t: 0, turn: 0, blink: false, squash: 0, flip: false, crown: false, outfit }); };
    c.clearRect(0, 0, S, S); c.save();
    if (id === 'key') { c.translate(S / 2, S / 2); drawKey(c, S * 0.4); }
    else if (id === 'comet') { c.scale(2, 2); c.beginPath(); c.moveTo(S * 0.06, S * 0.36); c.bezierCurveTo(S * 0.18, S * 0.02, S * 0.3, S * 0.48, S * 0.44, S * 0.12); strokeRibbon(c, 'comet', PALETTE[3]); }
    else if (id === 'firework') [[0.42, 0.55, 0.32, 5], [0.78, 0.25, 0.17, 4], [0.8, 0.78, 0.13, 3]].forEach(([x, y, r, col]) => {
      c.save(); c.translate(S * x, S * y); shapePath(c, 'firework', S * r); c.fillStyle = PALETTE[col]; c.fill(); c.strokeStyle = shade(PALETTE[col], -0.24); c.lineWidth = 3; c.stroke(); c.restore();
    });
    else if (id === 'wizard') pal('cat', 'wizard');
    else pal(id);
    c.restore();
  });
}

/** Paints every face and critter thumbnail on screen. Locked ones become silhouettes. */
export function paintThumbs(root: HTMLElement, t: number, skin?: string): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-face]').forEach((el) => {
    const c = el.getContext('2d')!;
    c.clearRect(0, 0, el.width, el.height); c.drawImage(faceSprite(cleanFace(el.dataset.face), el.dataset.ring, el.width), 0, 0, el.width, el.height);
  });
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-critter]').forEach((el) => {
    const c = el.getContext('2d')!, id = el.dataset.critter!;
    c.clearRect(0, 0, el.width, el.height);
    c.save(); c.translate(el.width / 2, el.height * 0.56);
    drawCritter(c, critter(id), el.width * 0.29, { t, turn: 0, blink: false, squash: 0, flip: false, crown: false, tint: skin });
    c.restore();
    if (!el.dataset.own) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#B9ABB6'; c.fillRect(0, 0, el.width, el.height); c.globalCompositeOperation = 'source-over'; }
  });
}
