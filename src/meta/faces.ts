import type { SaveDataV2 } from '../game/types';

/** A face is one digit per part, in this order. */
export const FACE_PARTS = ['shape', 'skin', 'eyes', 'mouth', 'hair', 'hairColour', 'background'] as const;
export type FacePart = typeof FACE_PARTS[number];
export const FACE_COUNTS = [5, 9, 6, 6, 8, 8, 8] as const;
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
  return FACE_COUNTS.map((n, i) => { const d = '0123456789'.indexOf(raw[i] ?? 'x'); return d >= 0 && d < n ? d : 0; }).join('');
}

/** The face that always goes with a name, for bots and for players on older versions. */
export function faceFor(name: string): string {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return FACE_COUNTS.map((n) => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0;
    return ((h ^ (h >>> 13)) >>> 0) % n;
  }).join('');
}
export const randomFace = (rand: () => number = Math.random): string => FACE_COUNTS.map((n) => Math.floor(rand() * n)).join('');

export function withPart(face: string, part: FacePart, value: number): string {
  const i = FACE_PARTS.indexOf(part);
  return cleanFace(face.slice(0, i) + (value < FACE_COUNTS[i] ? value : 0) + face.slice(i + 1));
}

/** Adds " 2" when two players share a name. */
export const apart = (name: string, other: string): string => (name.toLowerCase() === other.toLowerCase() ? `${name} 2` : name);

/** Gives a face to anyone without one. Returns true if the save changed. */
export function ensureFaces(s: SaveDataV2): boolean {
  const p = s.profile, had = p.face && p.face2;
  p.face ||= randomFace(); p.face2 ||= randomFace();
  return !had;
}
