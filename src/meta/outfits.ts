import type { SaveDataV2 } from '../game/types';
import type { MatchResult } from './progression';

/** The best a player has done at something in one match from the main menu. */
export type FeatId = 'pct' | 'boops' | 'crownBoops' | 'fullBoostSec' | 'loop';
export type OutfitId = 'acorn' | 'flower' | 'explorer' | 'ninja' | 'viking' | 'jester' | 'goggles' | 'antenna' | 'wizard';

export interface Outfit { id: OutfitId; name: string; how: string; feat?: FeatId; target?: number; }
export const OUTFITS: Outfit[] = [
  { id: 'acorn', name: 'Acorn Cap', how: 'Finish a match with 10% of the map', feat: 'pct', target: 10 },
  { id: 'flower', name: 'Flower Crown', how: 'Finish a match with 25% of the map', feat: 'pct', target: 25 },
  { id: 'explorer', name: 'Explorer Hat', how: 'Finish a match with 50% of the map', feat: 'pct', target: 50 },
  { id: 'ninja', name: 'Ninja Headband', how: 'Boop 5 critters in one match', feat: 'boops', target: 5 },
  { id: 'viking', name: 'Viking Helmet', how: 'Boop 10 critters in one match', feat: 'boops', target: 10 },
  { id: 'jester', name: 'Jester Hat', how: 'Boop the critter wearing the crown', feat: 'crownBoops', target: 1 },
  { id: 'goggles', name: 'Racing Goggles', how: 'Spend 10 seconds at full boost in one match', feat: 'fullBoostSec', target: 10 },
  { id: 'antenna', name: 'Star Antenna', how: 'Claim 20% in one loop', feat: 'loop', target: 20 },
  { id: 'wizard', name: 'Wizard Hat', how: '6 keys' },     // no feat: only the Key Cabinet has it
];

export function recordFeats(s: SaveDataV2, r: MatchResult): void {
  const now: Record<FeatId, number> = { pct: r.pct, boops: r.kills, crownBoops: r.crownBoops, fullBoostSec: r.fullBoostSec, loop: r.bestLoop };
  for (const id of Object.keys(now) as FeatId[]) s.feats[id] = Math.max(s.feats[id], now[id]);
}

/** Hands over every outfit earned so far. Returns the names of new ones. */
export function grantOutfits(s: SaveDataV2): string[] {
  // Players from before outfits existed already have a best percentage on record.
  s.feats.pct = Math.max(s.feats.pct, s.highScorePct);
  const fresh = OUTFITS.filter((o) => o.feat && s.feats[o.feat] >= o.target! && !s.unlocks.outfits.includes(o.id));
  s.unlocks.outfits.push(...fresh.map((o) => o.id));
  return fresh.map((o) => o.name);
}
