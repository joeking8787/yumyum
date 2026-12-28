import type { PatternId } from '../game/types';
import type { OutfitId } from '../meta/outfits';
import { drawOutfit } from './outfits';

/** Nine player pastels: peach, mint, lavender, sky, buttercream, berry, coral, sage, periwinkle. */
export const PALETTE = ['#FFC4A3', '#A8E6CF', '#D4BBF9', '#9CD6FF', '#FFF0A5', '#FFA8C5', '#FF9E91', '#B8D8BA', '#B2C2FF'] as const;
const [PEACH, MINT, LAV, SKY, BUTTER, BERRY, CORAL, SAGE, PERI] = PALETTE;

export type TrailStyle = 'dots' | 'washi' | 'ticks' | 'zigzag' | 'stitch' | 'dash' | 'confetti' | 'puffs' | 'glow' | 'rainbow' | 'comet';
export type FxShape = 'heart' | 'star' | 'triangle' | 'bubble' | 'leaf' | 'drop' | 'crystal' | 'firework';
export type Tier = 'Starter' | 'Common' | 'Rare' | 'Epic' | 'Legend' | 'Secret';

/** group(b body, l/r left/right part, t tail), paint, then three points. */
type Tri = [group: string, paint: string, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number];

export interface Critter {
  id: string; name: string; tier: Tier; color: string; pattern: PatternId;
  trail: TrailStyle; fx: FxShape; ink: number; how: string;
  tris: Tri[]; round?: number; eyes?: [x: number, y: number, r: number]; cheeks?: boolean; whiskers?: boolean;
}

/** Faceted six-sided head from four triangles. m: main paint, k: chin paint. */
function head(w: number, top: number, bot: number, m = 'm', k = m, cy = 0): Tri[] {
  const t = w * 0.6, b = w * 0.62;
  return [
    ['b', m, -w, cy, -t, top, -b, bot], ['b', m, -t, top, t, top, b, bot],
    ['b', k, -t, top, b, bot, -b, bot], ['b', m, t, top, w, cy, b, bot],
  ];
}
/** A left-side part and its mirror image. */
const pair = (paint: string, ...p: [number, number, number, number, number, number]): Tri[] => [
  ['l', paint, ...p], ['r', paint, -p[0], p[1], -p[2], p[3], -p[4], p[5]],
];

const mk = (id: string, name: string, tier: Tier, color: string, pattern: PatternId, trail: TrailStyle, fx: FxShape,
  ink: number, how: string, tris: Tri[], extra: Partial<Critter> = {}): Critter => ({ id, name, tier, color, pattern, trail, fx, ink, how, tris, ...extra });

export const ROSTER: Critter[] = [
  mk('bunny', 'Bunny', 'Starter', PEACH, 'dots', 'dots', 'heart', 0, 'Your first friend', [
    ['t', 'w', -1.05, 0.5, -0.6, 0.25, -0.55, 0.75],
    ...pair('m', -0.42, -1.55, -0.12, -0.4, -0.56, -0.38), ...head(0.8, -0.5, 0.68), ['b', 'p', -0.1, 0.24, 0.1, 0.24, 0, 0.36]], { round: 0.24 }),
  mk('cat', 'Cat', 'Starter', LAV, 'stripes', 'washi', 'star', 0, 'Your first friend', [
    ['t', 'm', -0.6, 0.65, -1.15, 0.35, -0.85, 0.75], ['t', 'd', -1.15, 0.35, -1.25, -0.3, -0.92, 0.45],
    ...pair('d', -0.85, -1.05, -0.8, -0.15, -0.15, -0.5), ...head(0.88, -0.55, 0.68), ['b', 'p', -0.1, 0.24, 0.1, 0.24, 0, 0.36]], { whiskers: true }),
  mk('shiba', 'Shiba Pup', 'Common', BUTTER, 'hatch', 'ticks', 'triangle', 150, '150 Ink', [
    ['t', 'm', -0.6, 0.6, -1.25, 0.1, -0.75, 0.05], ['t', 'w', -1.25, 0.1, -0.95, -0.4, -0.75, 0.05],
    ...pair('o', -0.72, -1.0, -0.82, -0.2, -0.2, -0.5), ...head(0.88, -0.55, 0.72, 'o'), ['b', 'w', -0.52, 0.72, 0, 0.0, 0.52, 0.72], ['b', 'k', -0.13, 0.2, 0.13, 0.2, 0, 0.36]]),
  mk('frog', 'Frog', 'Common', MINT, 'dots', 'puffs', 'bubble', 180, '180 Ink', [
    ...pair('m', -0.85, -0.3, -0.5, -1.0, -0.12, -0.35), ...head(1.05, -0.4, 0.62, 'm', 'm', 0.15), ['b', 'w', -0.55, 0.62, 0, 0.3, 0.55, 0.62]], { round: 0.22, eyes: [0.5, -0.55, 0.19] }),
  mk('fox', 'Fox', 'Common', CORAL, 'diagonal', 'zigzag', 'leaf', 220, '220 Ink', [
    ['t', 'o', -0.5, 0.7, -1.2, 0.4, -0.7, 0.05], ['t', 'o', -1.2, 0.4, -1.3, -0.1, -0.7, 0.05], ['t', 'w', -1.3, -0.1, -1.05, -0.6, -0.7, 0.05],
    ...pair('d', -0.88, -1.1, -0.85, -0.15, -0.2, -0.5), ...head(0.92, -0.5, 0.5, 'o'), ['b', 'w', -0.55, 0.32, 0.55, 0.32, 0, 0.98]]),
  mk('bear', 'Bear', 'Common', SAGE, 'grid', 'stitch', 'star', 250, '250 Ink', [
    ...pair('d', -0.95, -0.7, -0.45, -0.95, -0.5, -0.4), ...head(0.86, -0.55, 0.72), ['b', 'w', -0.4, 0.6, 0, 0.06, 0.4, 0.6], ['b', 'k', -0.15, 0.2, 0.15, 0.2, 0, 0.38]], { round: 0.24 }),
  mk('duck', 'Duckling', 'Common', BUTTER, 'waves', 'dash', 'drop', 0, 'Reach level 3', [
    ['b', 'm', -0.12, -0.55, 0.1, -1.1, 0.25, -0.5], ...pair('d', -0.65, 0.05, -1.2, 0.3, -0.6, 0.65),
    ...head(0.82, -0.6, 0.75), ['b', 'O', -0.34, 0.22, 0.34, 0.22, 0, 0.58]]),
  mk('hamster', 'Hamster', 'Rare', PEACH, 'dots', 'confetti', 'drop', 0, '3-day streak', [
    ...pair('p', -0.75, -0.75, -0.4, -0.85, -0.45, -0.45), ...head(1.02, -0.5, 0.7, 'm', 'w', 0.2), ['b', 'k', -0.09, 0.16, 0.09, 0.16, 0, 0.27]], { round: 0.2, whiskers: true }),
  mk('redpanda', 'Red Panda', 'Rare', CORAL, 'stripes', 'washi', 'star', 420, '420 Ink', [
    ['t', 'R', -0.5, 0.75, -1.15, 0.55, -0.7, 0.2], ['t', 'w', -1.15, 0.55, -1.3, 0.1, -0.7, 0.2], ['t', 'R', -1.3, 0.1, -1.15, -0.45, -0.7, 0.2],
    ...pair('R', -0.98, -0.95, -0.85, -0.15, -0.25, -0.5), ...pair('w', -0.9, -0.8, -0.78, -0.35, -0.45, -0.5), ...head(0.9, -0.5, 0.7, 'R', 'w')]),
  mk('penguin', 'Penguin', 'Rare', SKY, 'chevrons', 'puffs', 'crystal', 0, 'Win a Blitz match', [
    ...pair('n', -0.7, -0.1, -1.2, 0.5, -0.65, 0.5), ...head(0.8, -0.85, 0.85, 'n'),
    ['b', 'w', -0.56, -0.3, 0.02, 0.85, -0.5, 0.85], ['b', 'w', 0.56, -0.3, 0.5, 0.85, -0.02, 0.85], ['b', 'O', -0.2, 0.08, 0.2, 0.08, 0, 0.36]]),
  mk('koala', 'Koala', 'Rare', SAGE, 'crosshatch', 'ticks', 'heart', 0, 'Win 3 matches', [
    ...pair('g', -1.2, -0.65, -0.6, -0.85, -0.7, 0.0), ...head(0.78, -0.55, 0.72, 'G'), ['b', 'k', -0.17, 0.0, 0.17, 0.0, 0, 0.46], ['b', 'w', -0.4, 0.72, 0, 0.5, 0.4, 0.72]], { round: 0.3, eyes: [0.42, -0.02, 0.15] }),
  mk('otter', 'Otter', 'Rare', PERI, 'waves', 'puffs', 'bubble', 0, 'Beat a Ghost Duel', [
    ['t', 'B', -0.5, 0.75, -1.15, 0.65, -0.65, 0.3], ['t', 'B', -1.15, 0.65, -1.35, 0.15, -0.8, 0.45],
    ...pair('B', -0.8, -0.6, -0.5, -0.75, -0.55, -0.35), ...head(0.85, -0.6, 0.72, 'B'), ['b', 'w', -0.55, 0.66, 0, 0.02, 0.55, 0.66]], { round: 0.14, whiskers: true }),
  mk('owl', 'Owl', 'Epic', LAV, 'feathers', 'glow', 'star', 0, 'Reach Silver League', [
    ...pair('d', -0.75, -0.2, -1.15, 0.65, -0.5, 0.8), ...pair('d', -0.85, -1.1, -0.75, -0.3, -0.1, -0.55), ...head(0.85, -0.65, 0.85),
    ['b', 'w', -0.42, 0.85, 0, 0.36, 0.42, 0.85], ['b', 'O', -0.13, 0.1, 0.13, 0.1, 0, 0.42]], { eyes: [0.36, -0.1, 0.25] }),
  mk('butterfly', 'Butterfly', 'Epic', BERRY, 'dots', 'glow', 'heart', 0, '7-day streak', [
    ...pair('m', -0.1, 0.0, -1.2, -0.9, -1.25, 0.0), ...pair('d', -0.1, 0.0, -0.5, -0.95, -1.2, -0.9),
    ...pair('v', -0.1, 0.1, -1.25, 0.0, -0.95, 0.75), ...pair('m', -0.1, 0.1, -0.95, 0.75, -0.3, 0.9),
    ...pair('k', -0.1, -0.35, -0.42, -1.15, -0.02, -0.4), ['b', 'w', -0.36, -0.3, 0.36, -0.3, 0, 0.95], ['b', 'w', -0.36, -0.3, 0, -0.62, 0.36, -0.3]], { eyes: [0.17, -0.18, 0.13], cheeks: false }),
  mk('turtle', 'Sea Turtle', 'Epic', MINT, 'hex', 'puffs', 'bubble', 0, 'Win a Giant Arena match', [
    ...pair('m', -0.55, -0.2, -1.3, -0.55, -0.85, 0.15), ...pair('m', -0.6, 0.45, -1.1, 0.95, -0.45, 0.75), ['t', 'm', -0.12, 0.75, 0.12, 0.75, 0, 1.1],
    ...head(0.88, -0.35, 0.85, 'T', 'T', 0.25), ['b', 'm', -0.5, -0.45, 0, -1.2, 0.5, -0.45], ['b', 'm', -0.5, -0.5, 0.5, -0.5, 0, 0.12]], { round: 0.12, eyes: [0.21, -0.46, 0.15], cheeks: false }),
  mk('axolotl', 'Axolotl', 'Epic', BERRY, 'waves', 'glow', 'heart', 650, '650 Ink', [
    ['t', 'm', -0.4, 0.7, -1.0, 0.95, -0.5, 0.3], ['t', 'd', -1.0, 0.95, -1.35, 0.6, -0.6, 0.45],
    ...pair('c', -0.6, -0.5, -0.95, -1.05, -0.35, -0.6), ...pair('c', -0.75, -0.3, -1.35, -0.5, -0.7, -0.05), ...pair('c', -0.8, 0.0, -1.3, 0.2, -0.7, 0.25), ...head(0.92, -0.55, 0.62, 'm', 'm', 0.1)], { round: 0.1, eyes: [0.5, 0.05, 0.13] }),
  mk('dragon', 'Baby Dragon', 'Legend', CORAL, 'scales', 'glow', 'star', 0, 'Gold League or 500 knock-outs', [
    ...pair('y', -0.55, -1.15, -0.55, -0.45, -0.15, -0.55), ...pair('v', -0.6, 0.1, -1.3, -0.65, -1.35, 0.15), ...pair('d', -0.6, 0.15, -1.35, 0.15, -0.95, 0.6),
    ['t', 'd', -0.4, 0.7, -1.05, 1.0, -0.3, 0.5], ...head(0.82, -0.58, 0.75), ['b', 'w', -0.45, 0.72, 0, 0.12, 0.45, 0.72]]),
  mk('unicorn', 'Starlight Unicorn', 'Secret', PERI, 'sparkle', 'rainbow', 'star', 0, 'Claim 100% without a single knock-out', [
    ['t', 'c', -0.5, -0.65, -1.15, -0.35, -0.75, 0.05], ['t', 'v', -0.8, -0.2, -1.3, 0.3, -0.7, 0.4], ['t', 'M', -0.72, 0.2, -1.15, 0.85, -0.45, 0.72],
    ...pair('W', -0.7, -0.95, -0.72, -0.35, -0.3, -0.55), ...head(0.8, -0.58, 0.68, 'W'), ['b', 'y', -0.2, -0.55, 0, -1.55, 0, -0.5], ['b', 'Y', 0, -0.5, 0, -1.55, 0.2, -0.55], ['b', 'p', -0.42, 0.68, 0, 0.2, 0.42, 0.68]]),
  // Key rewards. They stay last, because bots draw from the first 17.
  mk('mouse', 'Lantern Mouse', 'Epic', PERI, 'dots', 'dots', 'star', 0, '5 keys', [
    ['t', 'd', -0.45, 0.72, -1.05, 1.0, -0.6, 0.5], ['t', 'd', -1.05, 1.0, -1.3, 0.55, -0.85, 0.72],
    ['t', 'O', -1.48, 0.02, -0.98, 0.02, -1.23, -0.3], ['t', 'y', -1.48, 0.02, -0.98, 0.02, -1.23, 0.62],
    ...pair('d', -1.02, -0.42, -0.95, -1.08, -0.3, -0.42), ...pair('d', -0.95, -1.08, -0.4, -1.12, -0.3, -0.42), ...pair('p', -0.84, -0.5, -0.76, -0.92, -0.38, -0.5),
    ...head(0.8, -0.52, 0.7), ['b', 'w', -0.44, 0.7, 0, 0.08, 0.44, 0.7], ['b', 'p', -0.11, 0.22, 0.11, 0.22, 0, 0.37]], { round: 0.2, whiskers: true }),
  mk('phoenix', 'Phoenix', 'Legend', CORAL, 'feathers', 'glow', 'leaf', 0, '14 keys', [
    ['t', 'Y', -0.35, 0.7, -1.15, 1.1, -0.7, 0.45], ['t', 'O', -0.3, 0.78, -0.72, 1.32, -0.2, 0.9], ['t', 'y', -0.5, 0.55, -1.38, 0.62, -0.65, 0.25],
    ...pair('Y', -0.6, 0.35, -1.4, -0.75, -1.25, 0.1), ...pair('O', -0.55, 0.45, -1.25, 0.1, -0.95, 0.6),
    ['b', 'O', -0.4, -0.5, -0.42, -1.12, 0.05, -0.55], ['b', 'O', 0.4, -0.5, 0.42, -1.12, -0.05, -0.55], ['b', 'y', -0.22, -0.52, 0, -1.45, 0.22, -0.52],
    ...head(0.82, -0.6, 0.76), ['b', 'y', -0.44, 0.74, 0, 0.3, 0.44, 0.74], ['b', 'Y', -0.17, 0.12, 0.17, 0.12, 0, 0.46]], {}),
];
export const critter = (id: string): Critter => ROSTER.find((c) => c.id === id) ?? ROSTER[0];

/** Fixed paints. m, d and w derive from the critter's own colour. */
const PAINT: Record<string, string> = {
  k: '#4B3B4F', p: '#FF9DB5', O: '#FFA64D', y: '#FFD66B', Y: '#F2B53C', o: '#FFB26B', R: '#E8825F', n: '#5C7FB8', g: '#B4B9C9', G: '#CDD1DE',
  B: '#C09A83', v: '#C9A5F5', c: '#FF86B0', T: '#6FC5A4', M: '#8FE0D0', W: '#FBF8FF',
};

const parse = (c: string): [number, number, number] => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
/** Lightens (k > 0) towards white or darkens (k < 0) towards black. */
export function shade(color: string, k: number): string {
  const out = parse(color).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return '#' + out.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}
const memo = new Map<string, string>();
function lit(color: string, k: number): string {
  const step = Math.round(k * 50), key = color + step;
  let v = memo.get(key);
  if (!v) memo.set(key, v = shade(color, step / 50));
  return v;
}

export interface Pose { t: number; turn: number; blink: boolean; squash: number; flip: boolean; crown: boolean; tint?: string; alpha?: number; outfit?: OutfitId; /** Fixed swing, instead of one worked out from t and turn. */ wig?: number; }

const SUN_X = -0.651, SUN_Y = -0.759;
const pts = new Float64Array(Math.max(...ROSTER.map((c) => c.tris.length)) * 6);

const swing = (t: number, turn: number): number => Math.sin(t * 9) * (0.08 + Math.abs(turn) * 0.14 / 3.8);

/**
 * Keeps each critter's poses as ready-made pictures, so a frame costs one drawImage per actor.
 * Ear and tail swing snaps to 0.03 rad, too fine to notice.
 */
export class SpriteCache {
  private readonly map = new Map<string, HTMLCanvasElement>();
  /** `px` is device pixels per world unit. */
  draw(ctx: CanvasRenderingContext2D, c: Critter, r: number, p: Pose, px: number): void {
    const wig = Math.round(swing(p.t, p.turn) / 0.03), scale = Math.ceil(px * 4) / 4, half = r * 2.1;
    const key = `${c.id}${p.tint}${p.flip ? 1 : 0}${p.blink ? 1 : 0}${p.crown ? 'crown' : p.outfit ?? ''}${wig}/${scale}`;
    let el = this.map.get(key);
    if (!el) {
      if (this.map.size > 700) this.map.clear();
      el = document.createElement('canvas');
      el.width = el.height = Math.ceil(half * 2 * scale);
      const o = el.getContext('2d')!;
      o.scale(el.width / (half * 2), el.width / (half * 2)); o.translate(half, half);
      drawCritter(o, c, r, { ...p, turn: 0, squash: 0, alpha: undefined, wig: wig * 0.03 });
      this.map.set(key, el);
    }
    ctx.save();
    if (p.alpha !== undefined) ctx.globalAlpha *= p.alpha;
    ctx.scale(1 + 0.22 * p.squash, 1 - 0.2 * p.squash);
    ctx.rotate(p.turn * 0.035 * (p.flip ? -1 : 1));
    ctx.drawImage(el, -half, -half, half * 2, half * 2);
    ctx.restore();
  }
}

/** Draws a critter at the origin of ctx, `r` px in radius. */
export function drawCritter(ctx: CanvasRenderingContext2D, c: Critter, r: number, p: Pose): void {
  const main = p.tint ?? c.color, dir = p.flip ? -1 : 1;
  const wig = p.wig ?? swing(p.t, p.turn);
  ctx.save();
  if (p.alpha !== undefined) ctx.globalAlpha *= p.alpha;
  ctx.scale(r * (1 + 0.22 * p.squash) * dir, r * (1 - 0.2 * p.squash));
  ctx.rotate(p.turn * 0.035);
  ctx.lineJoin = 'round';

  const n = c.tris.length;
  for (let i = 0; i < n; i++) {
    const q = c.tris[i], g = q[0];
    // Swing ears, wings and tails around their first body-side point.
    const a = g === 'l' ? wig : g === 'r' ? -wig : g === 't' ? wig * 1.6 : 0;
    const ox = g === 't' ? -0.5 : g === 'l' ? -0.35 : g === 'r' ? 0.35 : 0, oy = g === 't' ? 0.5 : -0.1;
    const s = Math.sin(a), k = Math.cos(a);
    for (let j = 0; j < 3; j++) {
      const x = (q[2 + j * 2] as number) - ox, y = (q[3 + j * 2] as number) - oy;
      pts[i * 6 + j * 2] = ox + x * k - y * s; pts[i * 6 + j * 2 + 1] = oy + x * s + y * k;
    }
  }
  const trace = (i: number): void => {
    ctx.moveTo(pts[i * 6], pts[i * 6 + 1]); ctx.lineTo(pts[i * 6 + 2], pts[i * 6 + 3]); ctx.lineTo(pts[i * 6 + 4], pts[i * 6 + 5]); ctx.closePath();
  };
  // Sticker outline: plum keyline, then white paper edge.
  ctx.beginPath();
  for (let i = 0; i < n; i++) trace(i);
  const rnd = c.round ?? 0.04;
  ctx.strokeStyle = 'rgba(90,70,96,.55)'; ctx.lineWidth = rnd + 0.42; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = rnd + 0.26; ctx.stroke();

  for (let i = 0; i < n; i++) {
    const key = c.tris[i][1];
    const base = key === 'm' ? main : key === 'd' ? lit(main, -0.16) : key === 'w' ? '#FFFBF2' : PAINT[key];
    const cx = (pts[i * 6] + pts[i * 6 + 2] + pts[i * 6 + 4]) / 3, cy = (pts[i * 6 + 1] + pts[i * 6 + 3] + pts[i * 6 + 5]) / 3;
    const len = Math.sqrt(cx * cx + cy * cy) || 1;
    const k = (cx * dir * SUN_X + cy * SUN_Y) / len;
    ctx.beginPath(); trace(i);
    ctx.fillStyle = ctx.strokeStyle = lit(base, k * (k > 0 ? 0.3 : 0.12));
    ctx.lineWidth = rnd; ctx.stroke(); ctx.fill();
    if (r > 9) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.75 / 16; ctx.stroke(); }
  }

  const [ex, ey, er] = c.eyes ?? [0.36, 0.02, 0.16];
  if (c.cheeks !== false) {
    ctx.fillStyle = 'rgba(255,120,150,.5)';
    ctx.beginPath();
    for (const s of [-1, 1]) { ctx.moveTo(s * 0.6 + 0.13, 0.32); ctx.ellipse(s * 0.6, 0.32, 0.13, 0.09, 0, 0, 7); }
    ctx.fill();
  }
  if (c.whiskers) {
    ctx.strokeStyle = 'rgba(90,70,96,.45)'; ctx.lineWidth = 0.045; ctx.beginPath();
    for (const s of [-1, 1]) for (const d of [0.02, 0.14]) { ctx.moveTo(s * 0.55, 0.28 + d * 0.6); ctx.lineTo(s * 1.02, 0.2 + d * 1.6); }
    ctx.stroke();
  }
  if (p.outfit && !p.crown) { ctx.save(); ctx.translate(0, -0.82); drawOutfit(ctx, p.outfit); ctx.restore(); }
  for (const s of [-1, 1]) {
    const x = s * ex + 0.05, h = p.blink ? 0.15 : 1.12;
    // High-set eyes overlap a hat, so they get a white ring to stand out.
    if (c.id === 'owl' || c.id === 'frog' || (ey < -0.4 && p.outfit && !p.crown)) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, ey, er * 1.3, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#3B2D42'; ctx.beginPath(); ctx.ellipse(x, ey, er, er * h, 0, 0, 7); ctx.fill();
    if (!p.blink) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - er * 0.3 * dir, ey - er * 0.4, er * 0.38, 0, 7); ctx.fill(); }
  }
  if (p.crown) { ctx.translate(0, -0.82); drawCrown(ctx); }
  ctx.restore();
}

/** Golden origami crown, sitting on (0, 0) in critter units. */
export function drawCrown(ctx: CanvasRenderingContext2D): void {
  const P = [[-0.55, 0], [-0.68, -0.62], [-0.25, -0.3], [0, -0.8], [0.25, -0.3], [0.68, -0.62], [0.55, 0]];
  ctx.beginPath();
  P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = '#8A6420'; ctx.lineWidth = 0.2; ctx.stroke();
  ctx.fillStyle = '#FFD257'; ctx.fill();
  ctx.fillStyle = '#F0B432'; ctx.beginPath();
  ctx.moveTo(0, -0.8); ctx.lineTo(0.25, -0.3); ctx.lineTo(0, 0); ctx.moveTo(0.68, -0.62); ctx.lineTo(0.55, 0); ctx.lineTo(0.25, -0.3); ctx.fill();
  ctx.fillStyle = '#FFE9A3'; ctx.beginPath(); ctx.moveTo(-0.68, -0.62); ctx.lineTo(-0.25, -0.3); ctx.lineTo(-0.55, 0); ctx.fill();
}
