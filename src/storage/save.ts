import { MAP_SIZES, PLAYER_COUNTS } from '../game/engine';
import type { SaveDataV2 } from '../game/types';
import { cleanFace, cleanName, LABEL_MAX } from '../meta/faces';
import { critter } from '../render/creatures';

export const SAVE_KEY = 'yumyum_save_v2';

export function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function defaultSave(): SaveDataV2 {
  return {
    version: 2, highScorePct: 0, highScorePoints: 0, totalKills: 0, gamesPlayed: 0, bestTimeTo100Sec: null, fastest: { small: 0, medium: 0 }, activeCreatureId: 'bunny',
    // 'auto' means "whatever the active critter wears".
    selected: { skin: 'auto', pattern: 'auto', trail: 'auto', fx: 'auto', outfit: 'none', theme: 'meadow' },
    progression: { ink: 0, keys: 0, xp: 0, level: 1, trophies: 0, league: 'paper', totalCrownSec: 0, wins100: 0, zeroDeathWins: 0, matchWins: 0 },
    streak: { localDate: '', lastSeenEpochMs: 0, currentDays: 0, bestDays: 0, firstMatchBonusClaimed: false, quests: [] },
    unlocks: { unlockedCreatures: ['bunny', 'cat'], skins: [], patterns: [], trails: [], victoryFx: [], outfits: [], themes: ['meadow'], modes: ['classic'], achievements: [] },
    // Every feat and character must be listed, because loading drops keys that aren't here.
    feats: { pct: 0, boops: 0, crownBoops: 0, fullBoostSec: 0, loop: 0 },
    plays: { cat: 0, bunny: 0, mochi: 0, bear: 0, toast: 0, frog: 0, puppy: 0, onigiri: 0, pig: 0, pancake: 0, penguin: 0, panda: 0 },
    profile: { name: '', face: '', name2: '', face2: '' },
    multiplayer: { local2pWins: 0, local2pMatches: 0, ghostsBeaten: 0, savedGhosts: [] },
    settings: { soundOn: true, ambientOn: false, patternMode: false, controlMode: 'joystick', difficulty: 'easy', mapSize: 'medium', players: 0 },
  };
}

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Copies only fields whose type matches the default, so junk in a save can never reach the game. */
function merge<T>(base: T, raw: unknown): T {
  if (Array.isArray(base)) {
    return (Array.isArray(raw) ? [...new Set([...base, ...raw.filter((v): v is string => typeof v === 'string' && v.length < 40)])] : base) as T;
  }
  if (isDict(base)) {
    const out: Dict = {}, src = isDict(raw) ? raw : {};
    for (const k of Object.keys(base)) out[k] = merge(base[k], Object.hasOwn(src, k) ? src[k] : undefined);
    return out as T;
  }
  if (typeof base === 'number') return (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : base) as T;
  return (typeof raw === typeof base ? raw : base) as T;
}

/** Upgrades any older or damaged save to a valid SaveDataV2. Throws only when raw is not a save at all. */
export function migrateSave(raw: unknown): SaveDataV2 {
  if (!isDict(raw) || (raw.version !== 1 && raw.version !== 2)) throw new Error('Not a YumYum save');
  const s = merge(defaultSave(), raw);
  s.version = 2;
  const p = s.profile;
  p.name = cleanName(p.name); p.name2 = cleanName(p.name2); p.face = cleanFace(p.face); p.face2 = cleanFace(p.face2);
  const best = raw.bestTimeTo100Sec;
  s.bestTimeTo100Sec = typeof best === 'number' && best > 0 && Number.isFinite(best) ? best : null;
  if (isDict(raw.streak) && Array.isArray(raw.streak.quests)) {
    s.streak.quests = raw.streak.quests.filter(isDict).slice(0, 3)
      .map((q) => ({ id: String(q.id), target: Number(q.target) || 1, value: Number(q.value) || 0, claimed: q.claimed === true }));
  }
  if (isDict(raw.multiplayer) && Array.isArray(raw.multiplayer.savedGhosts)) {
    s.multiplayer.savedGhosts = raw.multiplayer.savedGhosts.filter(isDict).filter((g) => typeof g.bytes === 'string').slice(0, 8)
      .map((g) => ({ id: String(g.id), name: cleanName(g.name, LABEL_MAX), pct: Number(g.pct) || 0, bytes: String(g.bytes) }));
  }
  s.progression.level = Math.max(1, Math.floor(s.progression.level));
  if (!['joystick', 'drag'].includes(s.settings.controlMode)) s.settings.controlMode = 'joystick';
  if (!['easy', 'normal', 'hard'].includes(s.settings.difficulty)) s.settings.difficulty = 'easy';
  if (!MAP_SIZES.includes(s.settings.mapSize)) s.settings.mapSize = 'medium';
  if (!PLAYER_COUNTS.includes(s.settings.players)) s.settings.players = 0;
  if (!s.unlocks.outfits.includes(s.selected.outfit)) s.selected.outfit = 'none';
  if (!s.unlocks.unlockedCreatures.includes(s.activeCreatureId) || critter(s.activeCreatureId).id !== s.activeCreatureId) s.activeCreatureId = 'bunny';
  return s;
}

export interface LoadResult { save: SaveDataV2; notice: string | null; }
export function loadSave(store: Pick<Storage, 'getItem' | 'setItem'> | null): LoadResult {
  let text: string | null = null;
  try { text = store?.getItem(SAVE_KEY) ?? null; } catch { return { save: defaultSave(), notice: 'This browser blocks saving, so progress lasts until you close the game.' }; }
  if (!text) return { save: defaultSave(), notice: null };
  try { return { save: migrateSave(JSON.parse(text)), notice: null }; } catch {
    // Keep the damaged text aside in case a grown-up wants to rescue it.
    try { store?.setItem(SAVE_KEY + '_damaged', text); } catch { /* storage is full */ }
    return { save: defaultSave(), notice: 'Your save was damaged, so we started a fresh one.' };
  }
}

export function writeSave(store: Pick<Storage, 'setItem'> | null, save: SaveDataV2): boolean {
  try { if (!store) return false; store.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}

/** localStorage itself can throw when a browser blocks it. */
export function getStore(): Storage | null { try { return window.localStorage; } catch { return null; } }
