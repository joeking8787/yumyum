import type { SaveDataV2 } from '../game/types';
import { CHARACTERS, ownsCharacter, ownsItem } from './characters';

/** A face is one base-36 digit per part, in this order. */
export const FACE_PARTS = ['character', 'eyes', 'mouth', 'item', 'background'] as const;
export type FacePart = typeof FACE_PARTS[number];
export const FACE_COUNTS = [CHARACTERS.length, 6, 6, 5, 8] as const;
export const NAME_MAX = 12;
/** Room for a long critter name and the " 2" that tells namesakes apart. */
export const LABEL_MAX = 20;

/** Control and invisible characters. Joiners stay, because some scripts need them inside words. */
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\u034f\u115f\u1160\u2800\u3164\uffa0]/gu;

/** Tidies a name from a player, a save or another phone. Returns '' when nothing visible is left. */
export function cleanName(raw: unknown, max = NAME_MAX): string {
  if (typeof raw !== 'string') return '';
  // Nobody types this much, and it keeps junk from another phone cheap.
  const text = raw.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(HIDDEN, '');
  const trim = (s: string): string => s.replace(/^[\s\u200c\u200d]+|[\s\u200c\u200d]+$/g, '').replace(/ {2,}/g, ' ');
  return trim([...trim(text)].slice(0, max).join(''));
}

/** Returns '' for no face at all. Any part that makes no sense becomes the first option. */
export function cleanFace(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '';
  return pack(FACE_COUNTS.map((n, i) => { const d = '0123456789abcdefghijklmnopqrstuvwxyz'.indexOf(raw[i] ?? '-'); return d >= 0 && d < n ? d : 0; }));
}
const pack = (parts: number[]): string => parts.map((n) => n.toString(36)).join('');
/** The choices in a face, in the order of FACE_PARTS. */
export const faceParts = (face: string): number[] => [...face].map((d) => parseInt(d, 36));

/** The face that always goes with a name, for bots and for players on older versions. */
export function faceFor(name: string): string {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return pack(FACE_COUNTS.map((n) => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0;
    return ((h ^ (h >>> 13)) >>> 0) % n;
  }));
}
/** A surprise picture, using only what this player has unlocked. */
export function randomFace(s: SaveDataV2, rand: () => number = Math.random): string {
  const pick = (list: number[]): number => list[Math.floor(rand() * list.length)], all = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
  const who = pick(all(FACE_COUNTS[0]).filter((i) => ownsCharacter(s, i)));
  return pack([who, pick(all(FACE_COUNTS[1])), pick(all(FACE_COUNTS[2])), pick(all(FACE_COUNTS[3]).filter((i) => ownsItem(s, who, i))), pick(all(FACE_COUNTS[4]))]);
}

/** Changes one part. A new character starts without an item, because items aren't shared. */
export function withPart(face: string, part: FacePart, value: number): string {
  const next = faceParts(cleanFace(face)), i = FACE_PARTS.indexOf(part);
  if (part === 'character' && next[0] !== value) next[FACE_PARTS.indexOf('item')] = 0;
  next[i] = value < FACE_COUNTS[i] ? value : 0;
  return pack(next);
}

/** The same face without anything this player hasn't unlocked. */
export function allowed(s: SaveDataV2, face: string): string {
  const [who, , , item] = faceParts(face);
  return !ownsCharacter(s, who) ? withPart(face, 'character', 0) : ownsItem(s, who, item) ? face : withPart(face, 'item', 0);
}

/** Adds " 2" when two players share a name. */
export const apart = (name: string, other: string): string => (name.toLowerCase() === other.toLowerCase() ? `${name} 2` : name);

/** Gives a face to anyone without one, and takes back anything not unlocked. Returns true if the save changed. */
export function ensureFaces(s: SaveDataV2): boolean {
  const p = s.profile, before = p.face + p.face2;
  p.face = p.face ? allowed(s, p.face) : randomFace(s); p.face2 = p.face2 ? allowed(s, p.face2) : randomFace(s);
  return before !== p.face + p.face2;
}

/** Counts a finished match towards the items of the characters in it. */
export function recordPlay(s: SaveDataV2, both: boolean): void {
  const faces = both ? [s.profile.face, s.profile.face2] : [s.profile.face];
  for (const who of new Set(faces.filter(Boolean).map((f) => faceParts(f)[0]))) s.plays[CHARACTERS[who].id]++;
}
