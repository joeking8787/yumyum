import { CONFIG } from '../game/config';
import { LEAGUE_IDS } from '../game/engine';
import type { GameModeId, LeagueId, MapSize, SaveDataV2 } from '../game/types';
import { bankKeys } from './cabinet';
import { collection } from './characters';
import { recordPlay } from './faces';
import { recordFeats } from './outfits';
import { creditDay, questInfo, rollover, updateQuest } from './quests';
import { checkUnlocks } from './unlocks';

export interface League { id: LeagueId; name: string; at: number; penalty: number; color: string; }
export const LEAGUES: League[] = [
  { id: 'paper', name: 'Paper', at: 0, penalty: 0, color: '#FFFDF7' },
  { id: 'slate', name: 'Slate', at: 400, penalty: 0, color: '#A9B7C9' },
  { id: 'bronze', name: 'Bronze', at: 1000, penalty: 8, color: '#E3A877' },
  { id: 'silver', name: 'Silver', at: 2000, penalty: 16, color: '#CFD8E6' },
  { id: 'gold', name: 'Gold', at: 3500, penalty: 24, color: '#FFD257' },
  { id: 'crowned', name: 'Crowned', at: 5500, penalty: 32, color: '#D4BBF9' },
  { id: 'legend', name: 'Legend', at: 8500, penalty: 40, color: '#FFA8C5' },
];
export function leagueFor(trophies: number): number {
  let i = 0;
  while (i < LEAGUES.length - 1 && trophies >= LEAGUES[i + 1].at) i++;
  return i;
}
export const xpToNext = (level: number): number => Math.round(120 * Math.pow(level, 1.35));
export const prestige = (level: number): number => Math.max(0, Math.floor((level - 50) / 10));

export interface MatchResult {
  kind: 'solo' | 'ghost' | '2p' | 'p2p';
  mode: GameModeId; size: MapSize; pct: number; kills: number; score: number;
  clear100: boolean;
  deaths: number;          // knock-outs, including the one that ended the match
  won: boolean;            // 100% clear, or first place when the clock ran out
  hadCrown: boolean; crownSec: number; bestLoop: number; durSec: number;
  crownBoops: number;      // boops of whoever wore the crown
  fullBoostSec: number;
  keys: number;            // won during the match
  ghostBeaten?: boolean;
  quit?: boolean;          // left before the end, so it doesn't count towards items
}
export interface Rewards { ink: number; xp: number; trophies: number; levels: number; lines: [label: string, ink: number][]; news: string[]; }

/** Pays out one finished match. The only place a save's progress changes after play. */
export function applyMatch(s: SaveDataV2, r: MatchResult, now: number): Rewards {
  const p = s.progression, solo = r.kind === 'solo', lines: [string, number][] = [];
  const pay = r.mode === 'giant' ? 1 : CONFIG.MAP_PAY[r.size];
  const had = collection(s);
  rollover(s, now);
  const add = (label: string, ink: number): void => { if (ink) lines.push([label, ink]); };

  add('Turf', Math.round(r.pct * CONFIG.INK_PER_PCT * pay));
  add('Boops', r.kills * CONFIG.INK_PER_KILL);
  if (r.clear100) add('Full clear', Math.round(CONFIG.INK_100_CLEAR_BONUS * pay));
  if (solo && r.mode === 'crown' && r.hadCrown) add('Crown bonus', lines.reduce((n, l) => n + l[1], 0));
  if (r.ghostBeaten) { add('Ghost beaten', CONFIG.INK_GHOST_WIN_BONUS); s.multiplayer.ghostsBeaten++; }

  let trophies = 0;
  if (solo) {
    add('First match today', creditDay(s, now));
    add('Spare keys', bankKeys(s, r.keys));
    const quest = (id: string, v: number): void => add(questInfo(id)?.name ?? '', updateQuest(s, id, v));
    quest('loop', r.bestLoop);
    quest('bounty', r.kills);
    if (r.clear100 && r.deaths === 0) quest('clear', 1);

    const before = p.trophies, penalty = r.deaths > 0 ? LEAGUES[leagueFor(p.trophies)].penalty : 0;
    p.trophies = Math.max(0, before + Math.round(r.pct * 2 * pay) + r.kills * 12 + (r.clear100 ? Math.round(150 * pay) : 0) - penalty);
    trophies = p.trophies - before;
    p.league = LEAGUE_IDS[leagueFor(p.trophies)];
    p.totalCrownSec += r.crownSec;
    if (r.won) p.matchWins++;
    if (r.clear100) {
      p.wins100++;
      if (r.deaths === 0) p.zeroDeathWins++;
      if (r.size !== 'large' && r.mode !== 'giant') s.fastest[r.size] = Math.min(s.fastest[r.size] || Infinity, r.durSec);
      else if (s.bestTimeTo100Sec === null || r.durSec < s.bestTimeTo100Sec) s.bestTimeTo100Sec = r.durSec;
    }
    s.highScorePct = Math.max(s.highScorePct, r.pct);
    s.highScorePoints = Math.max(s.highScorePoints, r.score);
    s.totalKills += r.kills;
    recordFeats(s, r);
  }

  let ink = lines.reduce((n, l) => n + l[1], 0);
  if (!solo) ink = Math.min(ink, CONFIG.INK_MULTIPLAYER_MATCH_CAP);
  p.ink += ink;
  s.gamesPlayed++;
  if (!r.quit) recordPlay(s, r.kind === '2p');
  const xp = Math.round(r.score / 10), from = p.level;
  p.xp += xp;
  while (p.xp >= xpToNext(p.level)) { p.xp -= xpToNext(p.level); p.level++; }
  s.streak.lastSeenEpochMs = Math.max(s.streak.lastSeenEpochMs, now);

  const news = p.level > from ? [`Level ${p.level}!`] : [];
  news.push(...checkUnlocks(s, {
    blitzWin: solo && r.mode === 'blitz' && r.won, giantWin: solo && r.mode === 'giant' && r.won,
    pacifistClear: solo && r.clear100 && r.kills === 0,
  }));
  news.push(...collection(s).filter((n) => !had.includes(n)));
  return { ink, xp, trophies, levels: p.level - from, lines, news };
}
