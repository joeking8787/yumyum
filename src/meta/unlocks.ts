import { LEAGUE_IDS, MODES } from '../game/engine';
import type { GameModeId, SaveDataV2, UnlockLedger } from '../game/types';
import { grantOutfits } from './outfits';
import { ROSTER, critter } from '../render/creatures';

/** Adds once. Returns false when it was already there. */
export function grant(list: string[], id: string): boolean {
  if (new Set(list).has(id)) return false;
  list.push(id);
  return true;
}

export interface Theme { id: string; name: string; ink: number; how: string; }
export const THEMES: Theme[] = [
  { id: 'meadow', name: 'Flower Meadow', ink: 0, how: 'Always yours' },
  { id: 'candy', name: 'Candy Cloud', ink: 0, how: 'Reach level 5' },
  { id: 'starry', name: 'Starry Picnic', ink: 400, how: '400 Ink' },
  { id: 'beach', name: 'Bubblegum Beach', ink: 0, how: 'Reach Silver League' },
  { id: 'moonlit', name: 'Moonlit Garden', ink: 0, how: '8 keys' },
];
export const ACHIEVEMENTS = [
  { id: 'first-clear', name: 'First Clear', how: 'Claim 100% once' },
  { id: 'crown-hoarder', name: 'Crown Hoarder', how: 'Wear the crown for 120 seconds in total' },
  { id: 'pacifist', name: 'Pacifist Run', how: 'Claim 100% without booping anyone' },
  { id: 'sweeper', name: 'Bot Sweeper', how: 'Boop 500 bots' },
  { id: 'unbroken', name: 'Unbroken', how: 'Play 30 days in a row' },
];

export function syncCosmetics(u: UnlockLedger): void {
  for (const id of u.unlockedCreatures) {
    const c = critter(id);
    if (c.id !== id) continue;
    grant(u.skins, c.color); grant(u.patterns, c.pattern); grant(u.trails, c.trail); grant(u.victoryFx, c.fx);
  }
}

/** Buys a critter or theme. Owning it already costs nothing. */
export function buy(s: SaveDataV2, kind: 'critter' | 'theme', id: string): boolean {
  const item = kind === 'critter' ? ROSTER.find((c) => c.id === id) : THEMES.find((t) => t.id === id);
  const list = kind === 'critter' ? s.unlocks.unlockedCreatures : s.unlocks.themes;
  if (!item?.ink || list.includes(id) || s.progression.ink < item.ink) return false;
  s.progression.ink -= item.ink;
  grant(list, id);
  syncCosmetics(s.unlocks);
  return true;
}

/** Facts about the match just played that a save cannot show by itself. */
export interface UnlockContext { blitzWin: boolean; giantWin: boolean; pacifistClear: boolean; }

/** Grants everything the save now qualifies for and returns names for the toast queue. Safe to repeat. */
export function checkUnlocks(s: SaveDataV2, x: UnlockContext = { blitzWin: false, giantWin: false, pacifistClear: false }): string[] {
  const news: string[] = [], p = s.progression, u = s.unlocks, league = LEAGUE_IDS.indexOf(p.league), days = s.streak.currentDays;
  const add = (ok: boolean, list: string[], id: string, label: string): void => { if (ok && grant(list, id)) news.push(label); };
  const pal = (ok: boolean, id: string): void => add(ok, u.unlockedCreatures, id, `New critter: ${critter(id).name}`);
  pal(p.level >= 3, 'duck');
  pal(days >= 3, 'hamster');
  pal(x.blitzWin, 'penguin');
  pal(p.matchWins >= 3, 'koala');
  pal(s.multiplayer.ghostsBeaten >= 1, 'otter');
  pal(league >= 3, 'owl');
  pal(days >= 7, 'butterfly');
  pal(x.giantWin, 'turtle');
  pal(league >= 4 || s.totalKills >= 500, 'dragon');
  pal(p.zeroDeathWins >= 1, 'unicorn');
  add(p.level >= 5, u.themes, 'candy', 'New arena: Candy Cloud');
  add(league >= 3, u.themes, 'beach', 'New arena: Bubblegum Beach');
  for (const m of Object.keys(MODES) as GameModeId[]) add(league >= LEAGUE_IDS.indexOf(MODES[m].league), u.modes, m, `New mode: ${MODES[m].name}`);
  const done = [p.wins100 >= 1, p.totalCrownSec >= 120, x.pacifistClear, s.totalKills >= 500, days >= 30];
  ACHIEVEMENTS.forEach((a, i) => add(done[i], u.achievements, a.id, `Badge: ${a.name}`));
  news.push(...grantOutfits(s).map((n) => `New outfit: ${n}`));
  syncCosmetics(u);
  return news;
}
