import { CONFIG } from '../game/config';
import type { SaveDataV2 } from '../game/types';
import { grant, syncCosmetics } from './unlocks';

export interface Reward { id: string; kind: 'trail' | 'fx' | 'critter' | 'outfit' | 'theme'; name: string; keys: number; }
/** Everything keys can open. Nothing here can be had any other way. */
export const REWARDS: Reward[] = [
  { id: 'comet', kind: 'trail', name: 'Comet ribbon', keys: 3 },
  { id: 'firework', kind: 'fx', name: 'Firework burst', keys: 4 },
  { id: 'mouse', kind: 'critter', name: 'Lantern Mouse', keys: 5 },
  { id: 'wizard', kind: 'outfit', name: 'Wizard Hat', keys: 6 },
  { id: 'moonlit', kind: 'theme', name: 'Moonlit Garden', keys: 8 },
  { id: 'phoenix', kind: 'critter', name: 'Phoenix', keys: 14 },
];

const shelf = (s: SaveDataV2, r: Reward): string[] => {
  const u = s.unlocks;
  return { trail: u.trails, fx: u.victoryFx, critter: u.unlockedCreatures, outfit: u.outfits, theme: u.themes }[r.kind];
};
export const ownsReward = (s: SaveDataV2, r: Reward): boolean => shelf(s, r).includes(r.id);
const complete = (s: SaveDataV2): boolean => REWARDS.every((r) => ownsReward(s, r));

/** Opens a reward. Once the cabinet is empty, any keys left over become Ink. */
export function buyReward(s: SaveDataV2, id: string): boolean {
  const r = REWARDS.find((x) => x.id === id), p = s.progression;
  if (!r || ownsReward(s, r) || p.keys < r.keys) return false;
  p.keys -= r.keys;
  grant(shelf(s, r), r.id);
  if (r.kind === 'critter') syncCosmetics(s.unlocks);
  if (complete(s)) { p.ink += p.keys * CONFIG.INK_PER_SPARE_KEY; p.keys = 0; }
  return true;
}

/** Keeps keys won in a match. Returns the Ink they are worth instead when there is nothing left to open. */
export function bankKeys(s: SaveDataV2, n: number): number {
  if (complete(s)) return n * CONFIG.INK_PER_SPARE_KEY;
  s.progression.keys += n;
  return 0;
}
