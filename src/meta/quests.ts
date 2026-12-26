import { CONFIG } from '../game/config';
import { Prng, hashString } from '../game/prng';
import type { QuestProgress, SaveDataV2 } from '../game/types';
import { localDate } from '../storage/save';

export interface QuestInfo { id: string; name: string; text: string; target: number; ink: number; }
export const QUESTS: QuestInfo[] = [
  { id: 'loop', name: 'One-Loop Wonder', text: 'Claim 18% in a single loop', target: 18, ink: 60 },
  { id: 'bounty', name: 'Bounty Hunter', text: 'Boop 5 bots in one match', target: 5, ink: 75 },
  { id: 'clear', name: 'Zero-Death 100%', text: 'Claim everything without being booped', target: 1, ink: 150 },
];
export const questInfo = (id: string): QuestInfo | undefined => QUESTS.find((q) => q.id === id);

export function questsFor(date: string): QuestProgress[] {
  const rng = new Prng(hashString(date)), left = QUESTS.slice(), out: QuestProgress[] = [];
  while (left.length) { const q = left.splice(rng.int(left.length), 1)[0]; out.push({ id: q.id, target: q.target, value: 0, claimed: false }); }
  return out;
}

/** True while the device clock reads more than five minutes earlier than a time we already saw. */
export const clockFrozen = (s: SaveDataV2, now: number): boolean => now < s.streak.lastSeenEpochMs - CONFIG.CLOCK_SKEW_TOLERANCE_MS;

/** Starts a new day if one has begun. A rolled-back clock changes nothing, and never costs a streak. */
export function rollover(s: SaveDataV2, now: number): void {
  const k = s.streak, today = localDate(now);
  if (clockFrozen(s, now) || (k.localDate && today <= k.localDate)) return;
  const [y, m, d] = today.split('-').map(Number);
  const yesterday = localDate(new Date(y, m - 1, d - 1, 12).getTime());
  if (k.localDate !== yesterday || !k.firstMatchBonusClaimed) k.currentDays = 0;
  k.localDate = today;
  k.firstMatchBonusClaimed = false;
  k.quests = questsFor(today);
}

/** Records the day's first finished match. Returns the bonus Ink. */
export function creditDay(s: SaveDataV2, now: number): number {
  const k = s.streak;
  if (clockFrozen(s, now) || k.firstMatchBonusClaimed) return 0;
  k.firstMatchBonusClaimed = true;
  k.currentDays++;
  k.bestDays = Math.max(k.bestDays, k.currentDays);
  return CONFIG.INK_DAILY_FIRST_MATCH;
}

export function updateQuest(s: SaveDataV2, id: string, value: number): number {
  const q = s.streak.quests.find((x) => x.id === id);
  if (!q || q.claimed) return 0;
  q.value = Math.max(q.value, Math.min(q.target, value));
  if (q.value < q.target) return 0;
  q.claimed = true;
  return questInfo(id)?.ink ?? 0;
}
