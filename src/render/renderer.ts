import { CONFIG } from '../game/config';
import type { Engine } from '../game/engine';
import type { Powerups } from '../game/powerups';
import { Prng, TAU } from '../game/prng';
import type { Entity, PatternId, PowerupId, Vec2 } from '../game/types';
import type { OutfitId } from '../meta/outfits';
import { PALETTE, SpriteCache, critter, drawCritter, shade, type FxShape, type TrailStyle } from './creatures';
import { faceSprite } from './faces';
import { facetTile, grainTile, patternTile, traceRegion } from './textures';

type Ctx = CanvasRenderingContext2D;
export interface Rect { x: number; y: number; w: number; h: number; }
export interface View { rect: Rect; cam: Camera; }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class Camera {
  x = 0; y = 0; zoom = 1;
  private fresh = true;
  /** Phones see a touch more world, big monitors draw everything larger. */
  static fit(r: Rect): number { return clamp(Math.min(r.w, r.h) / 640, 0.85, 1.7); }
  snap(): void { this.fresh = true; }
  private ease(x: number, y: number, zoom: number, dt: number): void {
    const k = this.fresh ? 1 : 1 - Math.pow(1 - CONFIG.CAMERA_LERP, dt * 60);
    this.x += (x - this.x) * k; this.y += (y - this.y) * k;
    this.zoom += (zoom - this.zoom) * (this.fresh ? 1 : k * 0.35);
    this.fresh = false;
  }
  follow(p: Vec2, angle: number, pct: number, r: Rect, dt: number): void {
    const t = clamp((pct - 5) / 55, 0, 1), z = CONFIG.ZOOM_MAX + (CONFIG.ZOOM_MIN_SOLO - CONFIG.ZOOM_MAX) * t;
    this.ease(p.x + Math.cos(angle) * CONFIG.CAMERA_LOOKAHEAD_PX, p.y + Math.sin(angle) * CONFIG.CAMERA_LOOKAHEAD_PX, z * Camera.fit(r), dt);
  }
  frame(a: Vec2, b: Vec2, r: Rect, dt: number): void {
    const z = Math.min(r.w / (Math.abs(a.x - b.x) + 420), r.h / (Math.abs(a.y - b.y) + 420));
    this.ease((a.x + b.x) / 2, (a.y + b.y) / 2, clamp(z, CONFIG.ZOOM_MIN_2P * Math.min(1, Camera.fit(r)), Camera.fit(r)), dt);
  }
  overview(x: number, y: number, zoom: number, dt: number): void { this.ease(x, y, zoom, dt); }
}

interface Biome { sky: string; sky2: string; floor: string; rim: string; rimDark: string; cloud: string; props: string[]; kind: 'daisy' | 'cotton' | 'star' | 'shell' | 'moon'; }
const BIOMES: Record<string, Biome> = {
  meadow: { sky: '#BFE8D4', sky2: '#D9F3E4', floor: '#FAF6EE', rim: '#FFFFFF', rimDark: '#8CCBAE', cloud: '#F2FFF8', props: ['#FFFFFF', '#FFC4A3', '#FFA8C5'], kind: 'daisy' },
  candy: { sky: '#FFCFE0', sky2: '#FFE3EC', floor: '#FFF7F2', rim: '#FFFFFF', rimDark: '#F09DBB', cloud: '#FFF4FA', props: ['#FFA8C5', '#9CD6FF', '#FFF0A5'], kind: 'cotton' },
  starry: { sky: '#8C82C9', sky2: '#A79FDC', floor: '#F4F0FA', rim: '#E9E2FF', rimDark: '#62589E', cloud: '#B9B1E8', props: ['#FFE48A', '#FFFFFF', '#D4BBF9'], kind: 'star' },
  beach: { sky: '#96DCEB', sky2: '#BDEBF3', floor: '#FBF1DD', rim: '#FFFFFF', rimDark: '#63B8CD', cloud: '#EEFCFF', props: ['#FFA8C5', '#FFC4A3', '#B2C2FF'], kind: 'shell' },
  moonlit: { sky: '#4F6C96', sky2: '#6F8DB5', floor: '#E9EFF7', rim: '#F4F8FF', rimDark: '#38507A', cloud: '#9DB4D6', props: ['#FFE48A', '#A9C4E8', '#C7B8EE'], kind: 'moon' },
};

interface Particle { x: number; y: number; vx: number; vy: number; rot: number; spin: number; life: number; max: number; size: number; color: string; shape: FxShape; }
interface Pop { text: string; x: number; y: number; life: number; color: string; size: number; }
interface Prop { x: number; y: number; s: number; rot: number; c: number; }

export function shapePath(c: Ctx, s: FxShape, r: number): void {
  c.beginPath();
  if (s === 'heart') { c.moveTo(0, r); c.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.7, -r * 1.3, 0, -r * 0.45); c.bezierCurveTo(r * 0.7, -r * 1.3, r * 1.6, -r * 0.2, 0, r); }
  else if (s === 'star') { for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r, a = i * TAU / 10 - TAU / 4; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } }
  else if (s === 'bubble') c.arc(0, 0, r * 0.8, 0, 7);
  else if (s === 'leaf') { c.moveTo(-r, 0); c.quadraticCurveTo(0, -r, r, 0); c.quadraticCurveTo(0, r, -r, 0); }
  else if (s === 'drop') { c.moveTo(0, -r); c.quadraticCurveTo(r * 1.2, r * 0.6, 0, r * 0.8); c.quadraticCurveTo(-r * 1.2, r * 0.6, 0, -r); }
  else if (s === 'crystal') { c.moveTo(0, -r); c.lineTo(r * 0.6, 0); c.lineTo(0, r); c.lineTo(-r * 0.6, 0); }
  else if (s === 'firework') { for (let i = 0; i < 16; i++) { const q = i % 2 ? r * 0.28 : i % 4 ? r * 0.75 : r * 1.1, a = i * TAU / 16; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } }
  else { c.moveTo(0, -r); c.lineTo(r * 0.9, r * 0.7); c.lineTo(-r * 0.9, r * 0.7); }
  c.closePath();
}

/** A chunky paper key, pointing down, about `r` px tall each way. */
export function drawKey(c: Ctx, r: number): void {
  const w = r * 0.3;
  c.save(); c.lineJoin = 'round'; c.beginPath();
  c.moveTo(0, -r); c.lineTo(r * 0.55, -r * 0.72); c.lineTo(r * 0.55, -r * 0.2); c.lineTo(w / 2, r * 0.08);
  c.lineTo(w / 2, r * 0.38); c.lineTo(r * 0.48, r * 0.38); c.lineTo(r * 0.48, r * 0.6); c.lineTo(w / 2, r * 0.6); c.lineTo(w / 2, r * 0.76); c.lineTo(r * 0.38, r * 0.76); c.lineTo(r * 0.38, r); c.lineTo(-w / 2, r);
  c.lineTo(-w / 2, r * 0.08); c.lineTo(-r * 0.55, -r * 0.2); c.lineTo(-r * 0.55, -r * 0.72); c.closePath();
  c.moveTo(0, -r * 0.68); c.lineTo(-r * 0.24, -r * 0.46); c.lineTo(0, -r * 0.24); c.lineTo(r * 0.24, -r * 0.46); c.closePath();
  c.strokeStyle = '#8A5F1C'; c.lineWidth = r * 0.42; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.24; c.stroke();
  c.fillStyle = '#F2B53C'; c.fill('evenodd');
  c.clip('evenodd'); c.fillStyle = '#FFD66B'; c.beginPath(); c.moveTo(-r, -r); c.lineTo(r * 0.1, -r); c.lineTo(-r * 0.05, r); c.lineTo(-r, r); c.fill();
  c.restore();
}

const POWER_COLORS: Record<PowerupId, string> = { bubble: '#9CD6FF', zoom: '#FFD257', jam: '#E8608F' };
/** A splat of jam about `r` px in radius, with a shine. */
function drawJam(c: Ctx, r: number): void {
  const at = (i: number): [number, number] => { const a = i * TAU / 12, q = r * (i % 2 ? 0.74 : i % 4 ? 1.2 : 1.05); return [Math.cos(a) * q, Math.sin(a) * q]; };
  c.beginPath();
  for (let i = 0; i <= 12; i++) { const p = at(i), n = at(i + 1), mx = (p[0] + n[0]) / 2, my = (p[1] + n[1]) / 2; if (i) c.quadraticCurveTo(...p, mx, my); else c.moveTo(mx, my); }
  c.closePath(); c.lineJoin = 'round'; c.fillStyle = POWER_COLORS.jam; c.strokeStyle = shade(POWER_COLORS.jam, -0.28); c.lineWidth = r * 0.14; c.stroke(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(-r * 0.32, -r * 0.36, r * 0.28, r * 0.15, -0.6, 0, 7); c.fill();
}
/** A powerup's picture, about `r` px in radius. */
export function drawPowerup(c: Ctx, kind: PowerupId, r: number): void {
  c.save(); c.lineJoin = 'round';
  if (kind === 'jam') drawJam(c, r * 0.95);
  else if (kind === 'bubble') {
    c.fillStyle = 'rgba(156,214,255,.55)'; c.strokeStyle = '#4FA8E8'; c.lineWidth = r * 0.12;
    c.beginPath(); c.arc(0, 0, r * 0.88, 0, 7); c.fill(); c.stroke();
    // Folds in the tissue paper.
    c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = r * 0.13; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, r * 0.6, 3.5, 4.6); c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.6, 0.6, 1.1); c.stroke();
  } else {
    // A paper cookie shaped like a lightning bolt.
    c.beginPath(); for (const [x, y] of [[0.22, -1], [-0.62, 0.16], [-0.08, 0.16], [-0.26, 1], [0.64, -0.24], [0.08, -0.24]]) c.lineTo(x * r, y * r); c.closePath();
    c.strokeStyle = '#A8741A'; c.lineWidth = r * 0.2; c.stroke(); c.fillStyle = '#FFD257'; c.fill();
    c.fillStyle = '#FFF0A5'; c.beginPath(); c.moveTo(0.14 * r, -0.8 * r); c.lineTo(-0.44 * r, 0.02 * r); c.lineTo(-0.16 * r, 0.02 * r); c.closePath(); c.fill();
  }
  c.restore();
}
/** A paper parcel with a ribbon bow, in its powerup's colour. */
function drawParcel(c: Ctx, kind: PowerupId, r: number): void {
  const col = POWER_COLORS[kind], dark = shade(col, -0.28);
  c.save(); c.lineJoin = 'round'; c.lineWidth = 2.5; c.strokeStyle = dark;
  c.fillStyle = shade(col, -0.16); c.fillRect(-r, -r * 0.6, r * 2, r * 1.7);
  c.fillStyle = '#FFFDF8'; c.fillRect(-r, -r * 0.8, r * 2, r * 1.7); c.strokeRect(-r, -r * 0.8, r * 2, r * 1.7);
  c.fillStyle = col; c.fillRect(-r * 0.2, -r * 0.8, r * 0.4, r * 1.7); c.fillRect(-r, -r * 0.12, r * 2, r * 0.36);
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(s * r * 0.75, -r * 1.35); c.lineTo(s * r * 0.75, -r * 0.65); c.closePath(); c.fill(); c.stroke(); }
  c.beginPath(); c.arc(0, -r * 0.84, r * 0.2, 0, 7); c.fill(); c.stroke();
  c.restore();
}

const boostColor = (b: number): string => (b < 1 / 3 ? '#4FA8E8' : b < 2 / 3 ? '#FFD257' : '#FF7FB0');

/** Draws a ribbon along the current path. */
export function strokeRibbon(c: Ctx, style: TrailStyle, color: string): void {
  const base = c.globalAlpha;
  c.lineJoin = 'round'; c.lineCap = 'round';
  const s = (w: number, col: string, a = 1, dash?: number[], off = 0): void => {
    c.globalAlpha = base * a; c.lineWidth = w; c.strokeStyle = col; c.setLineDash(dash ?? []); c.lineDashOffset = off; c.stroke();
  };
  if (style === 'glow') s(22, color, 0.35);
  s(14, shade(color, -0.28)); s(10, color);
  if (style === 'stitch') s(2, '#fff', 0.95, [6, 6]);
  else if (style === 'dash') s(4, '#fff', 0.8, [12, 12]);
  else if (style === 'puffs') s(8, '#fff', 0.65, [0.1, 17]);
  else if (style === 'dots' || style === 'glow') s(4.5, '#fff', 0.9, [0.1, 12]);
  else if (style === 'comet') { s(6, '#FFD66B', 1, [24, 18]); s(3, '#fff', 1, [10, 32]); s(4.5, '#fff', 0.95, [0.1, 42], -33); }
  else {
    c.lineCap = 'butt';
    if (style === 'washi') s(10, '#fff', 0.5, [7, 7]);
    else if (style === 'ticks') s(6, shade(color, -0.35), 0.7, [3, 10]);
    else if (style === 'zigzag') { s(5, '#fff', 0.8, [6, 12]); s(10, shade(color, -0.2), 0.7, [3, 15], -8); }
    else PALETTE.slice(3, 7).forEach((col, i) => s(style === 'rainbow' ? 10 : 5, col, 1, style === 'rainbow' ? [12, 36] : [5, 35], -i * (style === 'rainbow' ? 12 : 10)));
  }
  c.setLineDash([]); c.globalAlpha = base;
}

export interface Look { creatureId: string; color: string; pattern: PatternId; trail: TrailStyle; fx: FxShape; outfit?: OutfitId; }
let lookFacet: HTMLCanvasElement | undefined;
const lookTiles = new Map<PatternId, HTMLCanvasElement | null>();

/** The Style tab's preview: the critter on its own turf, with its ribbon behind it and its burst above. */
export function drawLook(c: Ctx, w: number, h: number, look: Look, time: number): void {
  const x = w * 0.4, y = h * 0.57, R = h * 0.24;
  c.clearRect(0, 0, w, h);
  c.beginPath(); c.moveTo(x, y);
  c.bezierCurveTo(w * 0.62, h * 1.02, w * 0.68, h * 0.3, w * 0.97, h * 0.62);
  c.save(); c.lineWidth = 1; // The ribbon is drawn at twice match size, like the critter.
  c.setTransform(c.getTransform().scale(2)); strokeRibbon(c, look.trail, look.color); c.restore();
  const turf = (dy: number): void => { c.beginPath(); c.ellipse(x, y + R * 0.72 + dy, w * 0.27, h * 0.21, 0, 0, 7); };
  turf(9); c.fillStyle = shade(look.color, -0.24); c.fill();
  turf(0); c.fillStyle = look.color; c.fill();
  c.fillStyle = c.createPattern(lookFacet ??= facetTile(), 'repeat')!; c.fill();
  if (!lookTiles.has(look.pattern)) lookTiles.set(look.pattern, patternTile(look.pattern));
  const tile = lookTiles.get(look.pattern);
  // Stronger than in a match, so the choice is easy to see.
  if (tile) { c.save(); c.globalAlpha = 0.22; c.fillStyle = c.createPattern(tile, 'repeat')!; c.fill(); c.restore(); }
  c.lineWidth = 3.5; c.strokeStyle = shade(look.color, -0.24); c.stroke();
  c.fillStyle = 'rgba(90,70,96,.2)'; c.beginPath(); c.ellipse(x, y + R * 0.95, R * 0.95, R * 0.35, 0, 0, 7); c.fill();
  [[0.08, 0.36, 15], [0.17, 0.14, 20], [0.66, 0.2, 18]].forEach(([u, v, size], i) => {
    c.save(); c.translate(w * u, h * v + Math.sin(time * 2 + i * 2) * 5); c.rotate(Math.sin(time * 1.4 + i) * 0.25);
    shapePath(c, look.fx, size); c.fillStyle = look.color; c.fill(); c.strokeStyle = shade(look.color, -0.24); c.lineWidth = 2.5; c.stroke(); c.restore();
  });
  c.save(); c.translate(x, y + Math.sin(time * 2.4) * 3);
  drawCritter(c, critter(look.creatureId), R, { t: time * 0.6, turn: 0, blink: time % 3.4 > 3.29, squash: 0, flip: false, crown: false, tint: look.color, outfit: look.outfit });
  c.restore();
}

export class Renderer {
  readonly ctx: Ctx;
  w = 0; h = 0;
  theme = 'meadow';
  patternMode = false;
  names = true;
  calm = false;             // reduced motion
  /** Trail and burst style by entity id; anything missing uses the critter's own. */
  styles = new Map<number, { trail: TrailStyle; fx: FxShape; outfit?: OutfitId }>();
  private dpr = 1;
  private readonly facet: CanvasPattern;
  private readonly grain: CanvasPattern;
  private readonly patterns = new Map<PatternId, CanvasPattern | null>();
  private readonly regions = new WeakMap<Engine, (Path2D | undefined)[]>();
  private readonly flash = new Float32Array(16);
  private readonly blink = new Float32Array(16).map(() => 1 + Math.random() * 4);
  private readonly face = new Float32Array(16).fill(1);
  private parts: Particle[] = [];
  private pops: Pop[] = [];
  private props: Prop[] = [];
  private clouds: { a: number; d: number; s: number; tris: number[][] }[] = [];
  private time = 0;
  private shake = 0;
  private readonly sprites = new SpriteCache();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.facet = this.ctx.createPattern(facetTile(), 'repeat')!;
    this.grain = this.ctx.createPattern(grainTile(), 'repeat')!;
    const rng = new Prng(9);
    for (let i = 0; i < 130; i++) this.props.push({ x: rng.next() * TAU, y: i % 3 ? rng.range(0.9, 0.985) : Math.sqrt(rng.next()) * 0.88, s: rng.range(0.7, 1.4), rot: rng.next() * TAU, c: rng.int(3) });
    for (let i = 0; i < 16; i++) {
      const tris: number[][] = [];
      // Four overlapping faceted puffs, bigger in the middle.
      for (const [px, py, pr] of [[-62, 8, 30], [58, 10, 27], [24, -12, 42], [-22, -8, 46]]) {
        const ring = Array.from({ length: 8 }, (_, k) => { const a = k * TAU / 8 + 0.2, q = pr * rng.range(0.9, 1.08); return [px + Math.cos(a) * q, py + Math.sin(a) * q * 0.86]; });
        ring.forEach((p, k) => { const n = ring[(k + 1) % 8]; tris.push([px - pr * 0.15, py - pr * 0.2, p[0], p[1], n[0], n[1]]); });
      }
      this.clouds.push({ a: i / 16 * TAU + rng.range(-0.1, 0.1), d: rng.range(130, 420), s: rng.range(0.9, 1.9), tris });
    }
    this.resize();
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
  }

  toScreen(v: View, x: number, y: number): Vec2 {
    return { x: v.rect.x + v.rect.w / 2 + (x - v.cam.x) * v.cam.zoom, y: v.rect.y + v.rect.h / 2 + (y - v.cam.y) * v.cam.zoom };
  }

  clearFx(): void { this.parts = []; this.pops = []; this.flash.fill(0); this.shake = 0; }

  burst(x: number, y: number, color: string, shape: FxShape, count: number, power = 1): void {
    const shapes: FxShape[] = [shape, 'triangle', shape, 'star', 'heart'];
    for (let i = 0; i < count && this.parts.length < 300; i++) {
      const a = Math.random() * TAU, v = (60 + Math.random() * 190) * power, max = 0.6 + Math.random() * 0.6;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, rot: a, spin: (Math.random() - 0.5) * 12, life: max, max, size: 5 + Math.random() * 7, color: i % 3 ? color : PALETTE[i % 9], shape: shapes[i % 5] });
    }
  }
  /** Paper sparks thrown back from a boosting critter, more of them as it speeds up. */
  private sparks(e: Entity, dt: number): void {
    if (Math.random() > dt * (24 + 36 * e.boost) || this.parts.length >= 300) return;
    const a = e.angle + Math.PI + (Math.random() - 0.5) * 1.1, v = 90 + Math.random() * 120, R = CONFIG.VISUAL_RADIUS;
    this.parts.push({ x: e.x + Math.cos(a) * R, y: e.y + Math.sin(a) * R, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, spin: 8, life: 0.45, max: 0.45, size: 5 + e.boost * 5, color: boostColor(e.boost), shape: 'star' });
  }
  confetti(x: number, y: number): void { for (let i = 0; i < 5; i++) this.burst(x + (Math.random() - 0.5) * 300, y + (Math.random() - 0.5) * 300, PALETTE[i * 2], 'star', 34, 1.8); }
  pop(text: string, x: number, y: number, color = '#5A4660', size = 22): void { this.pops.push({ text, x, y, life: 1.1, color, size }); }
  flashTurf(id: number): void { this.flash[id] = 1; }
  bump(): void { this.shake = this.calm ? 0 : 1; }
  fxOf(e: Entity): FxShape { return this.styles.get(e.id)?.fx ?? critter(e.creatureId).fx; }

  draw(eng: Engine, views: View[], alpha: number, dt: number, ghost?: Engine, key?: Vec2 | null): void {
    const c = this.ctx;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 4);
    for (let i = 0; i < 16; i++) {
      this.flash[i] = Math.max(0, this.flash[i] - dt * 2.5);
      this.blink[i] -= dt;
      if (this.blink[i] < -0.11) this.blink[i] = 2.8 + Math.random() * 2.7;
    }
    for (const e of eng.state.entities) e.squashPhase = Math.max(0, e.squashPhase - dt / 0.24);
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2.5; p.vy = p.vy * (1 - dt * 2.5) + 90 * dt; p.rot += p.spin * dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const p of this.pops) { p.life -= dt; p.y -= 42 * dt; }
    this.pops = this.pops.filter((p) => p.life > 0);

    if (!this.calm && dt > 0) for (const e of eng.state.entities) if (e.alive && (e.boost > 0 || e.edgeSec > 0)) this.sparks(e, dt);

    const regions = this.refresh(eng), ghostTurf = ghost ? this.refresh(ghost)[1] : undefined;
    for (const v of views) {
      const { rect: r, cam } = v, k = this.dpr;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.save();
      c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
      this.sky(eng, v);
      const z = cam.zoom * k, sx = Math.sin(this.time * 70) * this.shake * 5, sy = Math.cos(this.time * 83) * this.shake * 5;
      c.setTransform(z, 0, 0, z, (r.x + r.w / 2 - cam.x * cam.zoom + sx) * k, (r.y + r.h / 2 - cam.y * cam.zoom + sy) * k);
      const hw = r.w / 2 / cam.zoom + 60, hh = r.h / 2 / cam.zoom + 60;
      const seen = (x: number, y: number, m = 0): boolean => Math.abs(x - cam.x) < hw + m && Math.abs(y - cam.y) < hh + m;
      this.floor(eng, seen);
      this.turf(eng, regions);
      if (ghostTurf && ghost) {
        c.setLineDash([14, 10]); c.lineWidth = 4; c.strokeStyle = shade(ghost.entity(1).color, -0.3); c.globalAlpha = 0.45; c.stroke(ghostTurf); c.setLineDash([]); c.globalAlpha = 1;
      }
      this.rim(eng);
      if (key && seen(key.x, key.y)) this.key(key);
      if (eng.power) this.battle(eng.power, seen);
      for (const e of eng.state.entities) if (e.alive && e.trail.length) this.ribbon(e, eng, alpha);
      if (ghost) { c.globalAlpha = 0.45; for (const e of ghost.state.entities.slice(0, 1)) if (e.alive) { this.ribbon(e, ghost, alpha); this.actor(e, ghost, alpha, cam.zoom, 0.45); } c.globalAlpha = 1; }
      for (const e of eng.state.entities) if (e.alive && seen(e.x, e.y)) this.actor(e, eng, alpha, cam.zoom);
      this.effects(seen);
      c.restore();
    }
    if (views.length > 1) { c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.fillStyle = '#fff'; const r = views[1].rect; if (r.x) c.fillRect(r.x - 3, 0, 6, this.h); else c.fillRect(0, r.y - 3, this.w, 6); }
  }

  private refresh(eng: Engine): (Path2D | undefined)[] {
    let list = this.regions.get(eng);
    if (!list) this.regions.set(eng, list = []);
    for (const e of eng.state.entities) if (eng.grid.dirty[e.id] || !list[e.id]) { list[e.id] = traceRegion(eng.grid, e.id); eng.grid.dirty[e.id] = 0; }
    return list;
  }

  private sky(eng: Engine, v: View): void {
    const c = this.ctx, b = BIOMES[this.theme] ?? BIOMES.meadow, { rect: r, cam } = v;
    c.fillStyle = b.sky; c.fillRect(r.x, r.y, r.w, r.h);
    const R = eng.state.arenaRadius;
    // Skip the clouds when the rim is off screen.
    if (Math.hypot(cam.x, cam.y) + Math.hypot(r.w, r.h) / 2 / cam.zoom < R - 20) return;
    c.save();
    c.translate(r.x + r.w / 2 - cam.x * cam.zoom, r.y + r.h / 2 - cam.y * cam.zoom); c.scale(cam.zoom, cam.zoom);
    c.fillStyle = b.sky2;
    c.beginPath(); for (let i = 0; i < 20; i++) { const a = i * TAU / 20, q = R + (i % 2 ? 190 : 330); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill();
    for (const q of this.clouds) {
      const a = q.a + (this.calm ? 0 : this.time * 0.006), x = Math.cos(a) * (R + q.d), y = Math.sin(a) * (R + q.d);
      c.save(); c.translate(x, y); c.scale(q.s, q.s);
      q.tris.forEach((t, i) => { c.beginPath(); c.moveTo(t[0], t[1]); c.lineTo(t[2], t[3]); c.lineTo(t[4], t[5]); c.closePath(); c.fillStyle = c.strokeStyle = shade(b.cloud, -[0.05, 0.075, 0.05, 0.02, 0, 0, 0.012, 0.03][i % 8]); c.lineWidth = 0.8; c.fill(); c.stroke(); });
      c.restore();
    }
    c.restore();
  }

  private arena(R: number, grow = 0): void {
    const c = this.ctx;
    c.beginPath();
    if ((CONFIG.ARENA_SHAPE as string) === 'circle') { c.arc(0, 0, R + grow, 0, TAU); return; }
    const h = CONFIG.ROUNDED_SQUARE_SIZE / 2 * (R / CONFIG.ARENA_RADIUS_CLASSIC) + grow, q = CONFIG.ROUNDED_SQUARE_CORNER_R + grow;
    c.moveTo(-h + q, -h); c.arcTo(h, -h, h, h, q); c.arcTo(h, h, -h, h, q); c.arcTo(-h, h, -h, -h, q); c.arcTo(-h, -h, h, -h, q); c.closePath();
  }

  private floor(eng: Engine, seen: (x: number, y: number, m?: number) => boolean): void {
    const c = this.ctx, b = BIOMES[this.theme] ?? BIOMES.meadow, R = eng.state.arenaRadius;
    c.save(); c.translate(0, 26); this.arena(R, 16); c.fillStyle = b.rimDark; c.fill(); c.restore();
    this.arena(R, 16); c.fillStyle = b.rim; c.fill();
    this.arena(R); c.fillStyle = b.floor; c.fill(); c.fillStyle = this.grain; c.fill();
    if (b.kind === 'star') {
      c.save(); this.arena(R); c.clip(); c.strokeStyle = 'rgba(212,187,249,.28)'; c.lineWidth = 34; c.beginPath();
      for (let i = -R; i < R; i += 200) { c.moveTo(i, -R); c.lineTo(i, R); c.moveTo(-R, i); c.lineTo(R, i); } c.stroke(); c.restore();
    }
    for (const p of this.props) {
      const x = Math.cos(p.x) * p.y * R, y = Math.sin(p.x) * p.y * R;
      if (!seen(x, y)) continue;
      const col = b.props[p.c];
      c.save(); c.translate(x, y); c.rotate(p.rot); c.scale(p.s, p.s);
      if (b.kind === 'daisy') {
        c.fillStyle = shade(col, -0.05); c.strokeStyle = 'rgba(140,110,90,.28)'; c.lineWidth = 1;
        for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); c.beginPath(); c.moveTo(0, 0); c.lineTo(-5, -12); c.lineTo(5, -12); c.closePath(); c.fill(); c.stroke(); }
        c.fillStyle = '#FFD66B'; c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill();
      } else if (b.kind === 'cotton') {
        c.fillStyle = col; c.globalAlpha = 0.75; c.fillRect(-9, -2.5, 18, 5); c.rotate(1.1); c.translate(16, 6); c.fillRect(-6, -2, 12, 4);
      } else if (b.kind === 'star') {
        c.globalAlpha = 0.55 + 0.45 * Math.sin(this.time * 2 + p.rot * 5); c.fillStyle = shade(col, -0.06); shapePath(c, 'star', 9); c.fill();
      } else if (b.kind === 'moon') {
        // Crescents, with fireflies glowing between them.
        if (p.c === 0) { c.globalAlpha = 0.3 + 0.2 * Math.sin(this.time * 2 + p.rot * 5); c.fillStyle = col; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = '#F2B53C'; c.beginPath(); c.arc(0, 0, 3.2, 0, 7); c.fill(); }
        else { c.fillStyle = col; c.beginPath(); c.arc(0, 0, 11, 0.9, 5.4); c.quadraticCurveTo(-5, 0, Math.cos(0.9) * 11, Math.sin(0.9) * 11); c.fill(); }
      } else {
        c.fillStyle = shade(col, -0.03); c.beginPath(); c.moveTo(0, 9); for (let i = 0; i <= 4; i++) { const a = Math.PI * (1.12 + i * 0.19); c.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); } c.fill();
        c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.4; c.beginPath(); for (let i = 1; i < 4; i++) { const a = Math.PI * (1.12 + i * 0.19); c.moveTo(0, 8); c.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); } c.stroke();
      }
      c.restore();
    }
  }

  private turf(eng: Engine, regions: (Path2D | undefined)[]): void {
    const c = this.ctx, es = eng.state.entities.filter((e) => eng.grid.counts[e.id] > 0 && regions[e.id]);
    // All the paper thickness first, so no wall ever covers a neighbour's top.
    c.save(); c.translate(0, 14); c.fillStyle = 'rgba(90,70,96,.10)'; for (const e of es) c.fill(regions[e.id]!); c.restore();
    c.save(); c.translate(0, 8); for (const e of es) { c.fillStyle = shade(e.color, -0.24); c.fill(regions[e.id]!); } c.restore();
    for (const e of es) {
      const p = regions[e.id]!;
      c.fillStyle = e.color; c.fill(p);
      c.fillStyle = this.facet; c.fill(p);
      let pat = this.patterns.get(e.pattern);
      if (pat === undefined) { const t = patternTile(e.pattern); this.patterns.set(e.pattern, pat = t ? c.createPattern(t, 'repeat') : null); }
      if (pat && (this.patternMode || e.isPlayer)) { c.globalAlpha = this.patternMode ? 0.34 : 0.09; c.fillStyle = pat; c.fill(p); c.globalAlpha = 1; }
      if (this.flash[e.id] > 0) { c.fillStyle = `rgba(255,255,255,${this.flash[e.id] * 0.55})`; c.fill(p); }
      c.lineJoin = 'round'; c.lineWidth = 3.5; c.strokeStyle = shade(e.color, -0.24); c.stroke(p);
      c.save(); c.translate(0, 2.2); c.lineWidth = 1.6; c.strokeStyle = 'rgba(255,255,255,.6)'; c.stroke(p); c.restore();
    }
  }

  private key(at: Vec2): void {
    const c = this.ctx, lift = this.calm ? 0 : Math.sin(this.time * 3) * 5, glow = this.calm ? 0.5 : 0.5 + Math.sin(this.time * 3) * 0.15;
    c.save(); c.translate(at.x, at.y);
    c.globalAlpha = glow; c.fillStyle = '#FFE9A8'; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + (this.calm ? 0 : this.time * 0.4), q = i % 2 ? 30 : 46; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); c.globalAlpha = 1;
    c.fillStyle = 'rgba(90,70,96,.22)'; c.beginPath(); c.ellipse(0, 26, 13 - lift * 0.4, 5, 0, 0, 7); c.fill();
    c.translate(0, -4 - lift); c.rotate(0.22); drawKey(c, 21);
    c.restore();
  }

  /** Battle's jam and parcels, on the ground. */
  private battle(power: Powerups, seen: (x: number, y: number) => boolean): void {
    const c = this.ctx;
    for (const j of power.jams) {
      if (!seen(j.x, j.y)) continue;
      c.save(); c.translate(j.x, j.y); c.rotate(j.x); c.globalAlpha = Math.min(1, j.left); drawJam(c, CONFIG.BATTLE_JAM_SIZE_PX / 2); c.restore();
    }
    for (const p of power.parcels) {
      if (!seen(p.x, p.y)) continue;
      const lift = this.calm ? 0 : Math.sin(this.time * 3 + p.x) * 4;
      c.save(); c.translate(p.x, p.y);
      c.fillStyle = 'rgba(90,70,96,.22)'; c.beginPath(); c.ellipse(0, 20, 18 - lift * 0.4, 6, 0, 0, 7); c.fill();
      c.translate(0, -2 - lift); c.rotate(this.calm ? 0 : Math.sin(this.time * 2 + p.y) * 0.08); drawParcel(c, p.kind, 16);
      c.restore();
    }
  }

  private rim(eng: Engine): void {
    const c = this.ctx, b = BIOMES[this.theme] ?? BIOMES.meadow, R = eng.state.arenaRadius;
    this.arena(R, 8); c.lineWidth = 20; c.strokeStyle = b.rim; c.stroke();
    this.arena(R, -2); c.lineWidth = 2.5; c.strokeStyle = b.rimDark; c.stroke();
    this.arena(R, 9); c.setLineDash([12, 12]); c.globalAlpha *= 0.6; c.stroke(); c.globalAlpha = 1; c.setLineDash([]);
  }

  private pos(e: Entity, eng: Engine, a: number): Vec2 {
    const p = e.id * 2 - 2;
    return { x: eng.prev[p] + (e.x - eng.prev[p]) * a, y: eng.prev[p + 1] + (e.y - eng.prev[p + 1]) * a };
  }

  private ribbon(e: Entity, eng: Engine, alpha: number): void {
    const c = this.ctx, t = e.trail, h = this.pos(e, eng, alpha);
    if (!t.length) return;
    c.beginPath(); c.moveTo(t[0].x, t[0].y);
    for (let i = 1; i < t.length - 1; i++) c.quadraticCurveTo(t[i].x, t[i].y, (t[i].x + t[i + 1].x) / 2, (t[i].y + t[i + 1].y) / 2);
    c.lineTo(h.x, h.y);
    strokeRibbon(c, this.styles.get(e.id)?.trail ?? critter(e.creatureId).trail, e.color);
  }

  private actor(e: Entity, eng: Engine, alpha: number, zoom: number, fade = 1): void {
    const c = this.ctx, p = this.pos(e, eng, alpha), cr = critter(e.creatureId), R = CONFIG.VISUAL_RADIUS;
    const cx = Math.cos(e.angle);
    if (Math.abs(cx) > 0.25) this.face[e.id] = cx < 0 ? -1 : 1;
    c.fillStyle = 'rgba(90,70,96,.2)'; c.beginPath(); c.ellipse(p.x, p.y + R * 0.95, R * 0.95, R * 0.4, 0, 0, 7); c.fill();
    c.save(); c.translate(p.x, p.y);
    if (e.isPlayer && fade === 1) {
      // A little nose arrow shows exactly where a player is heading.
      c.save(); c.rotate(e.angle); c.fillStyle = '#fff'; c.strokeStyle = '#5A4660'; c.lineWidth = 2; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(R + 16, 0); c.lineTo(R + 7, -6); c.lineTo(R + 7, 6); c.closePath(); c.stroke(); c.fill(); c.restore();
    }
    if (e.shieldTimer > 0) {
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.globalAlpha = Math.min(1, e.shieldTimer * 2) * 0.9; c.setLineDash([8, 6]); c.lineDashOffset = this.time * 30;
      c.beginPath(); c.arc(0, 0, R + 12, 0, 7); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    if (e.zoomSec > 0) {
      c.save(); c.rotate(e.angle); c.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const y = (i - 2) * 7, run = this.calm ? 0 : (this.time * 5 + i * 0.37) % 1, x = -R - 8 - run * 16, len = 16 + (i % 2) * 10;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - len, y); c.globalAlpha = 1 - run * 0.6;
        c.strokeStyle = '#A8741A'; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#FFD257'; c.lineWidth = 3; c.stroke();
      }
      c.restore();
    }
    if (this.calm && e.boost > 0) { c.strokeStyle = boostColor(e.boost); c.lineWidth = 4; c.beginPath(); c.arc(0, 0, R + 7, 0, 7); c.stroke(); }
    if (e.jamSlowSec > 0) { c.save(); c.translate(0, R * 0.8); c.scale(1.25, 0.6); drawJam(c, R); c.restore(); }
    const q = e.squashPhase, spring = q > 0 ? Math.sin(q * Math.PI * 1.5 + Math.PI / 2 * (1 - q)) * q : 0;
    this.sprites.draw(c, cr, R, {
      t: this.calm ? 0 : this.time + e.id, turn: e.turnRate, blink: this.blink[e.id] < 0, squash: spring,
      flip: this.face[e.id] < 0, crown: fade === 1 && eng.state.crownId === e.id, tint: e.color, alpha: fade,
      outfit: fade === 1 ? this.styles.get(e.id)?.outfit : undefined, // A ghost shares the player's id.
    }, zoom * this.dpr);
    if (e.bubbleSec > 0) {
      // Flickers just before it bursts.
      const wob = this.calm ? 0 : Math.sin(this.time * 6) * 1.5, r = R + 18;
      c.globalAlpha = e.bubbleSec > 0.7 || this.calm || Math.sin(this.time * 30) > 0 ? 1 : 0.45;
      c.beginPath(); c.ellipse(0, 0, r + wob, r - wob, 0, 0, 7); c.fillStyle = 'rgba(156,214,255,.2)'; c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#4FA8E8'; c.lineWidth = 2.5; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, r - 7, 3.6, 4.5); c.stroke(); c.globalAlpha = 1;
    }
    c.restore();
    if (this.names) {
      const k = 1 / Math.min(1, zoom * 1.1), size = 26 * k, gap = 4 * k;
      c.font = `700 ${11.5 * k}px ${FONT}`; c.textAlign = 'left'; c.lineJoin = 'round';
      const y = p.y + R * 1.5 + 12 * k, x = p.x - (size + gap + c.measureText(e.name).width) / 2, tx = x + size + gap;
      c.drawImage(faceSprite(e.face, e.color, size * zoom * this.dpr), x, y - 4 * k - size / 2, size, size);
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3.5; c.strokeText(e.name, tx, y); c.fillStyle = '#5A4660'; c.fillText(e.name, tx, y);
    }
  }

  private effects(seen: (x: number, y: number) => boolean): void {
    const c = this.ctx;
    for (const p of this.parts) {
      if (!seen(p.x, p.y)) continue;
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = Math.min(1, p.life / p.max * 2);
      shapePath(c, p.shape, p.size); c.fillStyle = p.color; c.fill(); c.strokeStyle = shade(p.color, -0.24); c.lineWidth = 1.4; c.stroke(); c.restore();
    }
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const p of this.pops) {
      const k = Math.min(1, (1.1 - p.life) * 8);
      c.globalAlpha = Math.min(1, p.life * 2.5);
      c.font = `800 ${p.size * (0.6 + 0.4 * k + 0.25 * Math.sin(k * Math.PI))}px ${FONT}`;
      c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeText(p.text, p.x, p.y); c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.globalAlpha = 1;
  }
}
export const FONT = 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", Quicksand, Nunito, "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif';
