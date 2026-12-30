import { faceFor } from '../meta/faces';
import { CONFIG } from './config';
import { stepBoost } from './boost';
import { cutsSelf, cutsTrail, headOn } from './collision';
import { clampToArena, Grid } from './grid';
import { BotController, type BotPreset } from './ai';
import { Powerups, clearPowers } from './powerups';
import { PI, Prng, TAU, dcos, dequantize, dist, dsin, quantize, wrap, datan2 } from './prng';
import { ROSTER, PALETTE, shade } from '../render/creatures';
import type { Entity, GameModeId, GameState, LeagueId, MapSize, PatternId, PowerupId } from './types';

export const DT = 1 / 60;
/** Steering is read every 6 ticks (10 Hz) as one byte, live and in replays alike. */
export const TICKS_PER_SAMPLE = 60 / CONFIG.REPLAY_SAMPLE_HZ;
export const SHRINK_END_RADIUS = 320;
export const LEAGUE_IDS: LeagueId[] = ['paper', 'slate', 'bronze', 'silver', 'gold', 'crowned', 'legend'];

export interface ModeInfo { name: string; blurb: string; radius: number; speed: number; grid: number; limit: number; league: LeagueId; }
const { ARENA_RADIUS_CLASSIC: RC, SPEED_CLASSIC: SC, GRID_SIZE_STANDARD: GS } = CONFIG;
export const MODES: Record<GameModeId, ModeInfo> = {
  classic: { name: 'Classic', blurb: 'Claim the whole arena. No clock.', radius: RC, speed: SC, grid: GS, limit: 0, league: 'paper' },
  blitz: { name: 'Blitz', blurb: '60 speedy seconds. Finish first!', radius: CONFIG.ARENA_RADIUS_BLITZ, speed: CONFIG.SPEED_BLITZ, grid: GS, limit: 60, league: 'slate' },
  giant: { name: 'Giant Arena', blurb: 'A huge picnic with room to roam.', radius: CONFIG.ARENA_RADIUS_GIANT, speed: SC, grid: CONFIG.GRID_SIZE_GIANT, limit: 0, league: 'bronze' },
  shrink: { name: 'Shrinking Zone', blurb: 'The edge creeps in after 30 seconds.', radius: RC, speed: SC, grid: GS, limit: CONFIG.SHRINK_DELAY_SEC + (RC - SHRINK_END_RADIUS) / CONFIG.SHRINK_RATE_PX_PER_SEC, league: 'silver' },
  crown: { name: 'Crown Hunt', blurb: 'Two minutes. Keep the crown for double Ink.', radius: RC, speed: SC, grid: GS, limit: 120, league: 'gold' },
  battle: { name: 'Battle', blurb: '90 seconds of sneaky snacks.', radius: RC, speed: SC, grid: GS, limit: CONFIG.BATTLE_LIMIT_SEC, league: 'slate' },
};

const E: BotPreset = { tick: 0.35, cap: 260, aggression: 0.15, slow: true };
const N: BotPreset = { tick: 0.18, cap: 380, aggression: 0.40 };
const H: BotPreset = { tick: 0.09, cap: 520, aggression: 0.70 };
const L: BotPreset = { ...H, aggression: 0.9 };
const mix = (...parts: [BotPreset, number][]): BotPreset[] => parts.flatMap(([p, n]) => Array<BotPreset>(n).fill(p));
const LEAGUE_BOTS: BotPreset[][] = [
  mix([E, CONFIG.BOT_COUNT_EASY]), mix([E, 4], [N, 3]), mix([N, CONFIG.BOT_COUNT_NORMAL]), mix([N, 10]),
  mix([N, 7], [H, 4]), mix([H, CONFIG.BOT_COUNT_HARD]), mix([L, 12]),
];
export const DIFFICULTY_BOTS = { easy: mix([E, 5]), normal: mix([N, 7]), hard: mix([H, 9]) };

/** The league sits in the seed's last digit, so a challenge code's seed rebuilds the same bots. */
export const makeSeed = (league: number, random: number): number => Math.floor(random * 4e8) * 10 + league;
export function botsForSeed(seed: number, mode: GameModeId, players = 0, size: MapSize = 'large'): BotPreset[] {
  const bots = LEAGUE_BOTS[Math.min(6, seed % 10)].slice();
  while (mode === 'giant' && bots.length < 12) bots.push(bots[bots.length - 1]);
  return resize(bots, players ? players - 1 : Math.round(bots.length * mapScale(mode, size)));
}
/** Everyone on the map, counting people. 0 means "suit the map". */
export const PLAYER_COUNTS = [0, 4, 7, 10, 13];
export const MAP_SIZES: MapSize[] = ['small', 'medium', 'large'];
/** Giant Arena always has its own full-size map. */
export const mapScale = (mode: GameModeId, size: MapSize = 'large'): number => (mode === 'giant' ? 1 : CONFIG.MAP_SCALE[size]);
/** Changes how many bots there are while keeping the mix of easy and hard ones. */
export function resize(bots: BotPreset[], n: number): BotPreset[] {
  return bots.length === n ? bots : Array.from({ length: n }, (_, i) => bots[Math.floor(i * bots.length / n)]);
}

export interface HumanSpec { name: string; face?: string; creatureId: string; color: string; pattern: PatternId; }
export interface EngineOptions {
  mode: GameModeId; seed: number; humans: HumanSpec[]; bots: BotPreset[];
  /** Humans come back after a rest instead of ending the match. */
  humanRespawn?: boolean;
  /** Overrides the mode's clock. 0 means none. */
  limit?: number;
  size?: MapSize;
  /** Share of a knocked-out critter's turf that goes to the winner, 0 to 1. The rest is freed. */
  landShare?: number;
}
export type GameEvent =
  | { t: 'capture'; id: number; gain: number; x: number; y: number }
  | { t: 'kill'; id: number; by: number; x: number; y: number; pct: number; crown: boolean; /** Share of the arena the winner gained. */ land: number; /** Missing on a guest's phone, which only sees the critter vanish. */ how?: KnockOut;
      /** Where the ribbon was crossed, for a ribbon knock-out. */ at?: { x: number; y: number } }
  | { t: 'crown'; id: number }
  | { t: 'spawn'; id: number }
  | { t: 'boost'; id: number }
  | { t: 'victory'; id: number }
  | { t: 'timeup'; /** Battle ended early because only this critter was left, or 0 if nobody was. */ last?: number }
  // The rest happen only in Battle.
  | { t: 'parcel'; kind: PowerupId; x: number; y: number }
  | { t: 'pickup'; id: number; kind: PowerupId }
  | { t: 'use'; id: number; kind: PowerupId; x: number; y: number }
  | { t: 'jammed'; id: number; by: number }
  | { t: 'finalLap' }
  | { t: 'suddenDeath' };

/** What knocked a critter out: its ribbon crossed, heads bumped, its last turf taken, the wall, or its own ribbon (bots only). */
export type KnockOut = 'ribbon' | 'bump' | 'home' | 'wall' | 'self';

/** One line for the end screen on what knocked the player out. `who` is blank when nobody gets the credit. */
export function knockOutCause(how: KnockOut | undefined, who: string): string {
  switch (how) {
    case 'ribbon': return who ? `${who} crossed your ribbon` : 'Someone crossed your ribbon';
    case 'bump': return who ? `You bumped heads with ${who}` : 'You bumped heads with a critter your size';
    case 'home': return who ? `${who} took the last of your turf` : 'Your last turf was taken';
    case 'wall': return 'The wall closed over your turf';
    default: return '';
  }
}

/** The same for anyone in a list of results. */
export function knockOutNote(how: KnockOut | undefined, who: string): string {
  switch (how) {
    case 'ribbon': return `${who || 'Someone'} crossed the ribbon`;
    case 'bump': return who ? `Bumped heads with ${who}` : 'Bumped heads';
    case 'home': return `${who || 'Someone'} took the last turf`;
    default: return 'Never knocked out';
  }
}

const BOT_NAMES = ['Mochi', 'Pickle', 'Biscuit', 'Noodle', 'Waffles', 'Pudding', 'Sprout', 'Tofu', 'Pesto', 'Peanut', 'Dumpling', 'Nacho',
  'Olive', 'Crumpet', 'Bagel', 'Kiwi', 'Muffin', 'Radish', 'Taco', 'Truffle', 'Pretzel', 'Clementine', 'Ravioli', 'Gumdrop'];

export class Engine {
  readonly state: GameState;
  readonly grid: Grid;
  readonly rng: Prng;
  readonly prev: Float64Array;           // last tick's positions, for render interpolation
  readonly target = new Float64Array(16);
  readonly crownSec = new Float64Array(16);
  readonly fullBoostSec = new Float64Array(16);
  readonly bots: BotController;
  /** Snack parcels and their effects, in Battle only. */
  readonly power: Powerups | null;
  /** Each critter's latest knock-out, by id. */
  readonly lastOut: ({ by: number; how: KnockOut } | undefined)[] = [];
  /** Battle's last 30 seconds, and its last 15, when nobody comes back. */
  finalLap = false;
  suddenDeath = false;
  readonly speed: number;
  readonly limit: number;
  events: GameEvent[] = [];
  tick = 0;
  private readonly respawnAt = new Float64Array(16).fill(-1);
  private wallRadius: number;
  private readonly radius: number;       // before any shrinking
  /** Map size against the mode's full-size arena. */
  readonly scale: number;

  constructor(readonly opts: EngineOptions) {
    const m = MODES[opts.mode], k = this.scale = mapScale(opts.mode, opts.size), R = this.radius = m.radius * k;
    this.speed = m.speed;
    this.limit = opts.limit ?? (opts.mode === 'shrink' ? CONFIG.SHRINK_DELAY_SEC + (R - SHRINK_END_RADIUS) / CONFIG.SHRINK_RATE_PX_PER_SEC : m.limit);
    this.wallRadius = R;
    this.grid = new Grid(Math.round(m.grid * k), R);
    this.rng = new Prng(opts.seed);
    this.bots = new BotController(this);
    this.power = opts.mode === 'battle' ? new Powerups(this) : null;
    this.state = {
      phase: 'playing', mode: opts.mode, elapsedSec: 0, entities: [], crownId: null, crownDebounceTimer: 0,
      arenaRadius: R, totalPlayableCells: this.grid.total,
    };
    const colors = PALETTE.filter((c) => !opts.humans.some((h) => h.color === c));
    const names = BOT_NAMES.slice();
    const pool = ROSTER.slice(0, 17);
    const total = opts.humans.length + opts.bots.length;
    this.prev = new Float64Array((total + 1) * 2);
    for (let i = 0; i < total; i++) {
      const human = opts.humans[i] as HumanSpec | undefined, b = i - opts.humans.length;
      // Draw in a fixed order whatever the humans chose, so cosmetics never change the match.
      const name = names.splice(this.rng.int(names.length), 1)[0];
      const critter = pool[this.rng.int(pool.length)];
      const base = colors[Math.max(0, b) % colors.length];
      this.state.entities.push({
        id: i + 1, isPlayer: !!human, playerSlot: human ? (i === 0 ? 1 : 2) : undefined,
        name: human?.name ?? name, face: human?.face || faceFor(human?.name ?? name), creatureId: human?.creatureId ?? critter.id,
        color: human?.color ?? (b >= colors.length ? shade(base, -0.13) : base), pattern: human?.pattern ?? critter.pattern,
        x: 0, y: 0, angle: 0, turnRate: 0, alive: false, trail: [], cellCount: 0, kills: 0,
        shieldTimer: 0, blinkTimer: 3, squashPhase: 0, boost: 0, edgeSec: 0, offSec: 0,
        held: null, bubbleSec: 0, zoomSec: 0, jamFrozenSec: 0, jamSlowSec: 0,
      });
    }
    opts.bots.forEach((p, i) => this.bots.add(opts.humans.length + i + 1, p));
    for (const e of this.state.entities) if (!this.spawn(e)) this.respawnAt[e.id] = 1;
  }

  entity(id: number): Entity { return this.state.entities[id - 1]; }
  pct(id: number): number { return this.grid.pct(id); }
  score(e: Entity, pct = this.pct(e.id)): number { return Math.round(pct * 100) + e.kills * CONFIG.KILL_SCORE_BONUS; }
  speedOf(e: Entity): number {
    let k = 1 + CONFIG.BOOST_MAX * e.boost;
    if (e.zoomSec > 0) k = Math.min(CONFIG.BATTLE_SPEED_CAP, k * CONFIG.BATTLE_ZOOM_SPEED);
    if (e.jamSlowSec > 0) k *= CONFIG.BATTLE_JAM_SPEED;
    return this.speed * k;
  }
  isSafe(e: Entity): boolean { return this.grid.owner(e.x, e.y) === e.id; }
  humans(): Entity[] { return this.state.entities.filter((e) => e.isPlayer); }
  /** Best territory first, living critters before resting ones. Battle splits ties by boops. */
  ranking(): Entity[] {
    return this.state.entities.slice().sort((a, b) => this.grid.counts[b.id] - this.grid.counts[a.id] || (this.power ? b.kills - a.kills : 0) || a.id - b.id);
  }

  /** Steers a human. The byte is what a replay stores. */
  steer(id: number, byte: number): void { this.target[id] = dequantize(byte); }
  headingByte(id: number): number { return quantize(this.target[id]); }

  /** Fires a critter's powerup on the next steering sample. */
  use(id: number): void { this.power?.press(id); }

  /** Puts a knocked-out human back in (solo "Keep going"). */
  revive(id: number): boolean {
    this.state.phase = 'playing';
    return this.spawn(this.entity(id));
  }

  /** Hands a human's critter to a bot, for a dropped network player. */
  convertToBot(id: number, preset: BotPreset): void {
    this.entity(id).isPlayer = false;
    this.bots.add(id, preset);
  }

  private spawn(e: Entity): boolean {
    const R = this.state.arenaRadius, { grid, rng } = this, room = CONFIG.SPAWN_BASE_RADIUS;
    let bx = 0, by = 0, best = -1;
    for (let i = 0; i < 60; i++) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * (R - room - 40);
      const x = dcos(a) * r, y = dsin(a) * r;
      let free = grid.owner(x, y) === 0;
      for (let k = 0; k < 8 && free; k++) free = grid.owner(x + dcos(k * TAU / 8) * room, y + dsin(k * TAU / 8) * room) === 0;
      if (!free) continue;
      let near = 700, ok = true;
      for (const o of this.state.entities) {
        if (!o.alive || o === e) continue;
        const d = dist(o.x - x, o.y - y);
        if (o.isPlayer && !e.isPlayer && d < CONFIG.MIN_BOT_SPAWN_DIST_FROM_PLAYER * this.scale) { ok = false; break; }
        near = Math.min(near, d);
      }
      if (ok && near > best) { best = near; bx = x; by = y; }
    }
    // A returning human always gets a home, even when the arena is crowded.
    if (best < 0) {
      if (!e.isPlayer) return false;
      const a = rng.next() * TAU;
      bx = dcos(a) * R * 0.6; by = dsin(a) * R * 0.6;
      const c = grid.col(bx), row = grid.col(by), k = Math.ceil(room / grid.cell);
      for (let y = Math.max(0, row - k); y <= Math.min(grid.n - 1, row + k); y++) for (let x = Math.max(0, c - k); x <= Math.min(grid.n - 1, c + k); x++) {
        const i = y * grid.n + x;
        if (grid.cells[i] !== 255 && dist(grid.cx(x) - bx, grid.cx(y) - by) <= room) grid.set(i, 0);
      }
    }
    e.x = bx; e.y = by;
    // Start facing the middle, on a whole heading byte.
    e.angle = dequantize(quantize(datan2(-by, -bx) + rng.range(-0.8, 0.8)));
    this.target[e.id] = e.angle;
    e.alive = true; e.trail = []; e.turnRate = 0; e.shieldTimer = CONFIG.SPAWN_SHIELD_SEC; e.squashPhase = 1;
    e.boost = e.edgeSec = e.offSec = 0; clearPowers(e);
    this.prev[e.id * 2 - 2] = bx; this.prev[e.id * 2 - 1] = by;
    this.respawnAt[e.id] = -1;
    grid.disc(e.id, bx, by, room);
    e.cellCount = grid.counts[e.id];
    this.bots.reset(e);
    this.events.push({ t: 'spawn', id: e.id });
    return true;
  }

  /** `by` gets the credit. `landTo` gets the turf, or 0 leaves it free. */
  private eliminate(e: Entity, by: number, landTo: number, how: KnockOut, at?: { x: number; y: number }): void {
    if (!e.alive) return;
    const { grid } = this, pct = this.pct(e.id), crown = this.state.crownId === e.id, share = this.opts.landShare ?? CONFIG.LAND_SHARE;
    let land = 0;
    if (landTo && share) { const w = this.entity(landTo); land = grid.transfer(e.id, landTo, share, w.x, w.y) / grid.total * 100; } else grid.clear(e.id);
    this.events.push({ t: 'kill', id: e.id, by, x: e.x, y: e.y, pct, crown, land, how, ...(at && { at }) });
    e.alive = false; e.trail = []; e.boost = e.edgeSec = 0; clearPowers(e);
    this.lastOut[e.id] = { by, how };
    e.cellCount = 0;
    if (by && by !== e.id) this.entity(by).kills++;
    if (this.power && !e.isPlayer) this.respawnAt[e.id] = this.state.elapsedSec + CONFIG.BATTLE_RESPAWN_SEC;
    else if (!e.isPlayer) this.respawnAt[e.id] = this.state.elapsedSec + this.rng.range(2, 4);
    else if (this.opts.humanRespawn) this.respawnAt[e.id] = this.state.elapsedSec + 3;
  }

  /** Advances the match by one fixed 1/60 s tick. */
  step(): void {
    const s = this.state, { grid, prev } = this, es = s.entities;
    if (s.phase !== 'playing') return;
    const sample = this.tick % TICKS_PER_SAMPLE === 0;
    this.tick++; grid.stamp++;
    s.elapsedSec = this.tick * DT;

    if (this.power) this.phases(this.limit - s.elapsedSec);
    this.bots.update(DT);
    this.power?.before(sample, DT);
    const inset = CONFIG.HEAD_RADIUS, maxTurn = CONFIG.TURN_RATE_CAP * DT;
    for (const e of es) {
      if (!e.alive) continue;
      const p = e.id * 2 - 2;
      prev[p] = e.x; prev[p + 1] = e.y;
      const turn = e.jamFrozenSec > 0 ? 0 : Math.max(-maxTurn, Math.min(maxTurn, wrap(this.target[e.id] - e.angle)));
      e.angle = wrap(e.angle + turn);
      e.turnRate = turn / DT;
      const stride = this.speedOf(e) * DT;
      e.x += dcos(e.angle) * stride;
      e.y += dsin(e.angle) * stride;
      const hx = e.x, hy = e.y;
      if (clampToArena(e, s.arenaRadius, inset)) {
        // Slide along the rim at full speed, on whichever side the critter was already leaning.
        const n = datan2(hy - e.y, hx - e.x), side = wrap(e.angle - n) < 0 ? -1 : 1;
        e.angle = wrap(n + side * PI / 2);
        e.x = prev[p] + dcos(e.angle) * stride;
        e.y = prev[p + 1] + dsin(e.angle) * stride;
        clampToArena(e, s.arenaRadius, inset);
      }
      e.shieldTimer = Math.max(0, e.shieldTimer - DT);
      const at = { x: e.x, y: e.y };
      const idle = e.boost === 0;
      stepBoost(e, clampToArena(at, s.arenaRadius, inset + CONFIG.BOOST_EDGE_PX), DT);
      if (idle && e.boost > 0) this.events.push({ t: 'boost', id: e.id });
      if (e.boost === 1) this.fullBoostSec[e.id] += DT;
      if (!this.isSafe(e)) {
        if (!e.trail.length) e.trail.push({ x: prev[p], y: prev[p + 1] });
        const last = e.trail[e.trail.length - 1];
        if (dist(e.x - last.x, e.y - last.y) >= CONFIG.TRAIL_SAMPLE_SPACING) e.trail.push({ x: e.x, y: e.y });
      }
    }

    this.resolveCuts();
    this.power?.after(DT);

    // Captures run in ascending id order, after every cut of this tick.
    for (const e of es) {
      if (!e.alive || !e.trail.length || !this.isSafe(e)) continue;
      e.trail.push({ x: e.x, y: e.y });
      const gained = grid.capture(e.id, e.trail);
      e.trail = [];
      if (!gained) continue;
      e.squashPhase = 1;
      this.events.push({ t: 'capture', id: e.id, gain: gained / grid.total * 100, x: e.x, y: e.y });
      // Someone whose whole home was just swallowed has nowhere to return to.
      for (const o of es) if (o.alive && o !== e && grid.counts[o.id] === 0) this.eliminate(o, e.id, 0, 'home');
    }

    if (s.mode === 'shrink' && s.elapsedSec > CONFIG.SHRINK_DELAY_SEC) {
      s.arenaRadius = Math.max(SHRINK_END_RADIUS, this.radius - (s.elapsedSec - CONFIG.SHRINK_DELAY_SEC) * CONFIG.SHRINK_RATE_PX_PER_SEC);
      if (this.wallRadius - s.arenaRadius >= grid.cell / 2) {
        this.wallRadius = s.arenaRadius;
        grid.setRadius(s.arenaRadius);
        for (const o of es) if (o.alive && grid.counts[o.id] === 0) this.eliminate(o, 0, 0, 'wall');
      }
    }
    s.totalPlayableCells = grid.total;

    for (const e of es) {
      e.cellCount = grid.counts[e.id];
      if (!e.alive && !this.suddenDeath && this.respawnAt[e.id] >= 0 && s.elapsedSec >= this.respawnAt[e.id] && !this.spawn(e)) this.respawnAt[e.id] = s.elapsedSec + 1;
    }
    this.updateCrown();

    for (const e of es) if (e.alive && e.cellCount === grid.total) {
      s.phase = 'victory';
      this.events.push({ t: 'victory', id: e.id });
      return;
    }
    const up = this.suddenDeath ? es.filter((e) => e.alive) : null;
    if (up && up.length < 2) {
      s.phase = 'gameover';
      this.events.push({ t: 'timeup', last: up[0]?.id ?? 0 });
    } else if (this.limit && s.elapsedSec >= this.limit) {
      s.phase = 'gameover';
      this.events.push({ t: 'timeup' });
    }
  }

  /** Battle's Final Lap and Sudden Death, by the seconds left. */
  private phases(left: number): void {
    if (!this.limit) return;
    if (!this.finalLap && left <= CONFIG.BATTLE_FINAL_LAP_SEC) { this.finalLap = true; this.events.push({ t: 'finalLap' }); }
    if (!this.suddenDeath && left <= CONFIG.BATTLE_SUDDEN_DEATH_SEC) { this.suddenDeath = true; this.events.push({ t: 'suddenDeath' }); }
  }

  private resolveCuts(): void {
    const es = this.state.entities.filter((e) => e.alive);
    const safe = es.map((e) => this.isSafe(e));
    const guarded = es.map((e, i) => e.shieldTimer > 0 && safe[i]);
    const out = new Map<Entity, { by: number; how: KnockOut; at?: { x: number; y: number } }>();     // victim -> who gets the credit, and how
    for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
      const a = es[i], b = es[j];
      if (guarded[i] || guarded[j] || !headOn(a, b)) continue;
      const ca = this.grid.counts[a.id], cb = this.grid.counts[b.id];
      // A Bubble can't lose a bump. An even match against one still goes to it.
      const pa = a.bubbleSec > 0, pb = b.bubbleSec > 0;
      if (ca <= cb && !safe[i] && !pa) out.set(a, { by: ca === cb && !pb ? 0 : b.id, how: 'bump' });
      if (cb <= ca && !safe[j] && !pb) out.set(b, { by: ca === cb && !pa ? 0 : a.id, how: 'bump' });
    }
    for (let i = 0; i < es.length; i++) {
      const owner = es[i];
      if (safe[i] || owner.trail.length < 2 || owner.bubbleSec > 0) continue;
      // Crossing your own ribbon is harmless for people. Bots still play by the old rule, except in Battle.
      if (!owner.isPlayer && !this.power && cutsSelf(owner) && !out.has(owner)) out.set(owner, { by: owner.id, how: 'self' });
      for (let j = 0; j < es.length; j++) {
        // A pair close enough to bump heads was settled by the tie-breaker above.
        if (j === i || guarded[j] || out.has(owner) || headOn(owner, es[j])) continue;
        if (cutsTrail(es[j], owner)) out.set(owner, { by: es[j].id, how: 'ribbon', at: { x: es[j].x, y: es[j].y } });
      }
    }
    // Turf only goes to a winner who is still standing after every knock-out of this tick.
    for (const [victim, { by, how, at }] of out) this.eliminate(victim, by, by && by !== victim.id && !out.has(this.entity(by)) ? by : 0, how, at);
  }

  private updateCrown(): void {
    const s = this.state;
    let lead: Entity | null = null;
    for (const e of s.entities) if (e.alive && e.cellCount > 0 && (!lead || e.cellCount > lead.cellCount)) lead = e;
    const holder = s.crownId ? this.entity(s.crownId) : null;
    if (holder?.alive) this.crownSec[holder.id] += DT;
    if (!lead || lead === holder || (holder?.alive && holder.cellCount === lead.cellCount)) { s.crownDebounceTimer = 0; return; }
    s.crownDebounceTimer += DT;
    if (holder?.alive && s.crownDebounceTimer < CONFIG.CROWN_SWAP_DEBOUNCE_SEC) return;
    s.crownId = lead.id; s.crownDebounceTimer = 0; lead.squashPhase = 1;
    this.events.push({ t: 'crown', id: lead.id });
  }

  takeEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }
}
