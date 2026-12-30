import { CONFIG } from '../game/config';
import { Engine, MAP_SIZES, MODES, PLAYER_COUNTS, TICKS_PER_SAMPLE, botsForSeed } from '../game/engine';
import type { GameModeId, MapSize } from '../game/types';
import { LABEL_MAX, cleanFace, cleanName, faceFor } from '../meta/faces';
import { ROSTER, critter } from '../render/creatures';

export interface GhostChallengeCode {
  /** 2: winners take land, and riding the edge boosts. 3: quicker boost, unbroken strips. 4: map size and players. 5: any name, plus a face. */
  v: 3 | 4 | 5;
  seed: number;
  mode: GameModeId;
  size: MapSize;
  players: number; // 0 suits the map and league
  name: string;
  face: string;
  creatureId: string;
  pct: number;
  kills: number;
  durMs: number;
  bytes: string;   // base64url 10 Hz quantized headings
  crc32: number;   // integrity check
}

export function toBase64Url(b: Uint8Array): string {
  let s = '';
  for (const v of b) s += String.fromCharCode(v);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromBase64Url(s: string): Uint8Array {
  if (!/^[\w-]*$/.test(s)) throw new Error('bad characters');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
export function crc32(text: string): number {
  let c = ~0;
  for (let i = 0; i < text.length; i++) {
    c ^= text.charCodeAt(i);
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** Collects one heading byte per 6 ticks. */
export class Recorder {
  private readonly buf: number[] = [];
  /** False once a run is too long to share. */
  ok = true;
  push(byte: number): void {
    if (this.buf.length >= CONFIG.REPLAY_MAX_DECODED_BYTES) this.ok = false; else this.buf.push(byte);
  }
  bytes(): Uint8Array { return Uint8Array.from(this.buf); }
}

type Unsigned = Omit<GhostChallengeCode, 'crc32' | 'v'>;
/** Always writes the newest version. */
const body = (g: Unsigned): string =>
  [5, g.seed.toString(36), g.mode, toBase64Url(new TextEncoder().encode(g.name)), g.creatureId, Math.round(g.pct * 100), g.kills, Math.round(g.durMs), g.size, g.players, g.bytes, g.face].join('.');

/** The name and face in a split-up code, or null if either is not one the game could have written. */
function owner(p: string[]): { name: string; face: string } | null {
  if (p[1] !== '5') {
    const name = p[4].replace(/_/g, ' ');
    return /^\w[\w-]{0,15}$/.test(p[4]) ? { name, face: faceFor(name) } : null;
  }
  try {
    const name = new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(p[4])), face = p[12];
    return name && name === cleanName(name, LABEL_MAX) && face && face === cleanFace(face) ? { name, face } : null;
  } catch { return null; }
}

/** Dot-separated and URL-safe, about a quarter shorter than base64 over JSON, which keeps the QR scannable. */
export function encodeChallenge(g: Unsigned): string {
  const b = body(g);
  return `YUM.${b}.${crc32(b).toString(36)}`;
}

/** Made before the match rules changed, so replaying it would tell a different story. */
export const isOldChallenge = (text: string): boolean => /^YUM\.[12]\./.test(text.replace(/\s+/g, ''));

/** Returns null for anything malformed, oversized or altered. */
export function decodeChallenge(text: string): GhostChallengeCode | null {
  const p = text.replace(/\s+/g, '').split('.');
  if (p[0] !== 'YUM' || !(p[1] === '5' && p.length === 14 || p[1] === '4' && p.length === 13 || p[1] === '3' && p.length === 11)) return null;
  const v = +p[1] as 3 | 4 | 5, crc = parseInt(p[p.length - 1], 36), sum = crc32(p.slice(1, -1).join('.'));
  // Version 3 played by the same rules, always on the full-size map.
  if (p[1] === '3') p.splice(9, 0, 'large', '0');
  const size = p[9] as MapSize, players = +p[10], bytes = p[11];
  if (!MAP_SIZES.includes(size) || !PLAYER_COUNTS.includes(players)) return null;
  if (bytes.length > Math.ceil(CONFIG.REPLAY_MAX_DECODED_BYTES * 4 / 3) || sum !== crc) return null;
  const mode = p[3] as GameModeId;
  // Battle can't be replayed: codes have nowhere to keep Use presses.
  if (!Object.hasOwn(MODES, mode) || mode === 'battle' || !ROSTER.some((c) => c.id === p[5])) return null;
  const who = owner(p);
  if (!who) return null;
  const [seed, pct, kills, durMs] = [parseInt(p[2], 36), +p[6] / 100, +p[7], +p[8]];
  if (![seed, pct, kills, durMs].every((n) => Number.isFinite(n) && n >= 0) || seed >= 2 ** 32 || pct > 100 || kills > 9999) return null;
  try {
    const len = fromBase64Url(bytes).length;
    if (!len || len > CONFIG.REPLAY_MAX_DECODED_BYTES) return null;
  } catch { return null; }
  return { v, seed, mode, size, players, ...who, creatureId: p[5], pct, kills, durMs, bytes, crc32: crc };
}

/** Re-runs a recorded match in a second engine. */
export class GhostPlayer {
  readonly engine: Engine;
  private readonly data: Uint8Array;
  private readonly lastTick: number;
  finalPct = 0;
  done = false;

  constructor(code: GhostChallengeCode) {
    const c = critter(code.creatureId);
    this.data = fromBase64Url(code.bytes);
    this.lastTick = Math.round(code.durMs * 60 / 1000);
    this.engine = new Engine({
      mode: code.mode, size: code.size, seed: code.seed, bots: botsForSeed(code.seed, code.mode, code.players, code.size),
      humans: [{ name: code.name, face: code.face, creatureId: c.id, color: c.color, pattern: c.pattern }],
    });
  }

  step(): void {
    const e = this.engine;
    if (this.done) return;
    const i = e.tick / TICKS_PER_SAMPLE;
    if (Number.isInteger(i) && i < this.data.length) e.steer(1, this.data[i]);
    e.step();
    this.finalPct = Math.max(e.pct(1), 0);
    for (const ev of e.takeEvents()) if (ev.t === 'kill' && ev.id === 1) { this.finalPct = ev.pct; this.done = true; }
    if (e.state.phase !== 'playing' || e.tick >= this.lastTick) this.done = true;
  }
  score(): number { return Math.round(this.finalPct * 100) + this.engine.entity(1).kills * CONFIG.KILL_SCORE_BONUS; }
}
