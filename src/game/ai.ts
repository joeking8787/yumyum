import { CONFIG } from './config';
import { PI, TAU, datan2, dcos, dist, dsin, wrap } from './prng';
import type { Engine } from './engine';
import type { BotState, Entity, Vec2 } from './types';

export interface BotPreset { tick: number; cap: number; aggression: number; /** Hesitates before firing a powerup, in Battle. */ slow?: boolean; }

interface Brain {
  preset: BotPreset;
  think: number;        // seconds to the next decision
  heading: number;      // expansion heading
  bend: number;         // which way the loop curls, and how tightly
  phase: number;
  goal: Vec2 | null;
  prey: number;         // target id while cutting
  huntRest: number;     // seconds until it may roll for a cut again
  snack: Vec2 | null;   // the parcel it is heading for
  wait: number;         // seconds until a slow bot fires, or -1
}

/** Five states: expand, return, cut, evade and wander. Uses only the engine's PRNG, so replays match. */
export class BotController {
  private readonly brains = new Map<number, Brain>();
  constructor(private readonly g: Engine) {}

  add(id: number, preset: BotPreset): void {
    this.brains.set(id, { preset, think: 0, heading: 0, bend: 1, phase: 0, goal: null, prey: 0, huntRest: 2, snack: null, wait: -1 });
    const e = this.g.entity(id) as Entity | undefined;
    if (e?.alive) this.enter(e, this.brains.get(id)!, e.trail.length ? 'return' : 'expand');
  }

  reset(e: Entity): void {
    const b = this.brains.get(e.id);
    if (!b) return;
    b.goal = { x: e.x, y: e.y }; b.think = 0; b.huntRest = 2; b.snack = null; b.wait = -1;
    this.enter(e, b, 'wander');
  }

  update(dt: number): void {
    for (const [id, b] of this.brains) {
      const e = this.g.entity(id);
      if (!e.alive) continue;
      b.think -= dt; b.huntRest -= dt; b.phase += dt;
      e.stateTimer = (e.stateTimer ?? 0) - dt;
      if (b.think <= 0) { b.think += b.preset.tick; this.decide(e, b); if (this.g.power) this.battle(e, b); }
      if (b.wait >= 0 && (b.wait -= dt) < 0) { b.wait = -1; this.g.use(id); }
      this.steer(e, b);
    }
  }

  private enter(e: Entity, b: Brain, s: BotState): void {
    const { rng } = this.g;
    e.botState = s;
    b.prey = s === 'cut' ? b.prey : 0;
    if (s === 'wander') e.stateTimer = rng.range(0.6, 1.5);
    if (s === 'cut') e.stateTimer = 2.5;
    if (s === 'expand') {
      e.stateTimer = rng.range(4, 8);
      b.bend = (rng.next() < 0.5 ? -1 : 1) * rng.range(1.5, 2.5);
      b.heading = this.pickHeading(e);
    }
  }

  /** Prefers directions with a short walk out of home, then open ground, away from walls and rivals. */
  private pickHeading(e: Entity): number {
    const { grid, rng, state } = this.g, start = rng.next() * TAU;
    let best = -Infinity, pick = start;
    for (let k = 0; k < 10; k++) {
      const a = start + k * TAU / 10, c = dcos(a), s = dsin(a);
      let v = rng.next() * 2;
      let inside = true;
      for (let d = 40; d <= 440; d += 40) {
        const o = grid.owner(e.x + c * d, e.y + s * d);
        if (inside && o === e.id) { v -= 0.5; continue; }
        inside = false;
        v += o === 255 ? -1.5 : o === 0 ? 0.5 : o === e.id ? -0.2 : 0.6;
      }
      for (const r of state.entities) {
        if (!r.alive || r === e) continue;
        if (dist(r.x - e.x - c * 200, r.y - e.y - s * 200) < 200) v -= 1.5;
      }
      if (v > best) { best = v; pick = a; }
    }
    return pick;
  }

  private threat(e: Entity): number {
    let min = Infinity;
    for (const o of this.g.state.entities) {
      if (!o.alive || o === e) continue;
      for (let i = 0; i < e.trail.length; i += 5) min = Math.min(min, dist(o.x - e.trail[i].x, o.y - e.trail[i].y));
    }
    return min;
  }

  private decide(e: Entity, b: Brain): void {
    const { grid, state } = this.g;
    const out = e.trail.length > 0, length = e.trail.length * CONFIG.TRAIL_SAMPLE_SPACING;
    let st = e.botState ?? 'wander';

    if (out) {
      let near = Infinity;
      for (const o of state.entities) if (o.alive && o !== e) near = Math.min(near, dist(o.x - e.x, o.y - e.y));
      if (st !== 'cut' && near < CONFIG.BOT_EVADE_RADIUS) { if (st !== 'evade') this.enter(e, b, 'evade'); st = 'evade'; }
      else if (st === 'expand' && (length > b.preset.cap || (e.stateTimer ?? 0) <= 0
        || (length > 90 && this.threat(e) < CONFIG.BOT_RETURN_THREAT_RADIUS))) { this.enter(e, b, 'return'); st = 'return'; }
    } else if (st === 'return' || st === 'evade') {
      this.enter(e, b, 'wander'); e.stateTimer = 0.25; st = 'wander';
    }
    if (st === 'wander' && (e.stateTimer ?? 0) <= 0) { this.enter(e, b, 'expand'); st = 'expand'; }
    // Still at home after a while: this way out is no good.
    if (st === 'expand' && !out && (e.stateTimer ?? 0) <= 0) this.enter(e, b, 'expand');

    if (st === 'cut') {
      const prey = this.g.entity(b.prey);
      if ((e.stateTimer ?? 0) <= 0 || !prey.alive || prey.trail.length < 3 || length > b.preset.cap * 1.4) this.enter(e, b, out ? 'return' : 'expand');
      else b.goal = this.cutPoint(e, prey) ?? b.goal;
    } else if (st === 'expand' && b.huntRest <= 0) {
      b.huntRest = 0.8;
      this.hunt(e, b);
    }
    if (e.botState === 'return' || e.botState === 'evade') {
      b.goal = grid.nearest(e.id, e.x, e.y, Math.ceil((b.preset.cap * 1.6) / grid.cell)) ?? b.goal;
    }
  }

  /** Battle only: which parcel to fetch, and when to fire the one it holds. */
  private battle(e: Entity, b: Brain): void {
    const { state, power } = this.g, length = e.trail.length * CONFIG.TRAIL_SAMPLE_SPACING, free = e.botState === 'expand' || e.botState === 'wander';
    if (e.held || !free || !power!.parcels.some((p) => p === b.snack)) b.snack = null;
    if (!e.held && free && !b.snack && length <= CONFIG.BATTLE_BOT_SHORT_RIBBON_PX) {
      let best: number = CONFIG.BATTLE_BOT_PARCEL_PX;
      for (const p of power!.parcels) { const d = dist(p.x - e.x, p.y - e.y); if (d < best) { best = d; b.snack = p; } }
    }
    if (!e.held || b.wait >= 0) return;
    const go = e.held === 'bubble' ? length > 0 && this.threat(e) < CONFIG.BATTLE_BOT_BUBBLE_PX
      : e.held === 'zoom' ? length > b.preset.cap && e.botState === 'return'
      : state.entities.some((o) => o.alive && o !== e && dist(o.x - e.x, o.y - e.y) < CONFIG.BATTLE_BOT_JAM_PX && Math.abs(wrap(datan2(e.y - o.y, e.x - o.x) - e.angle)) < PI / 3);
    if (!go) return;
    if (b.preset.slow) b.wait = this.g.rng.range(CONFIG.BATTLE_BOT_WAIT_MIN_SEC, CONFIG.BATTLE_BOT_WAIT_MAX_SEC); else this.g.use(e.id);
  }

  private hunt(e: Entity, b: Brain): void {
    const { grid, state, rng } = this.g, crownHunt = state.mode === 'crown';
    let best = Infinity, prey: Entity | null = null, goal: Vec2 | null = null;
    for (const o of state.entities) {
      if (!o.alive || o === e || o.trail.length < 6 || o.shieldTimer > 0) continue;
      const p = this.cutPoint(e, o);
      if (!p) continue;
      const d = dist(p.x - e.x, p.y - e.y);
      const home = grid.nearest(o.id, o.x, o.y, 40)?.d ?? Infinity;
      if (d >= home) continue;           // the target would get home first
      if (o.isPlayer && this.huntersOf(o.id) >= CONFIG.MAX_CONCURRENT_PLAYER_HUNTERS) continue;
      const value = crownHunt && o.id === state.crownId ? d * 0.4 : d;
      if (value < best) { best = value; prey = o; goal = p; }
    }
    if (!prey) return;
    const keen = crownHunt && prey.id === state.crownId ? 1.5 : 1;
    if (rng.next() >= b.preset.aggression * keen) return;
    b.prey = prey.id; b.goal = goal;
    this.enter(e, b, 'cut');
  }

  huntersOf(id: number): number {
    let n = 0;
    for (const [bid, b] of this.brains) if (b.prey === id && this.g.entity(bid).alive && this.g.entity(bid).botState === 'cut') n++;
    return n;
  }

  private cutPoint(e: Entity, o: Entity): Vec2 | null {
    let best: number = CONFIG.BOT_CUT_SEARCH_RADIUS, p: Vec2 | null = null;
    for (let i = 0; i < o.trail.length; i += 2) {
      const d = dist(o.trail[i].x - e.x, o.trail[i].y - e.y);
      if (d < best) { best = d; p = o.trail[i]; }
    }
    return p;
  }

  private steer(e: Entity, b: Brain): void {
    const { g } = this, length = e.trail.length * CONFIG.TRAIL_SAMPLE_SPACING;
    let want: number;
    if (b.snack && (e.botState === 'expand' || e.botState === 'wander')) {
      const dx = b.snack.x - e.x, dy = b.snack.y - e.y;
      want = datan2(dy, dx);
      // Too close to turn onto it: carry straight on and come round again, instead of circling it.
      if (Math.abs(wrap(want - e.angle)) > 1.1 && dist(dx, dy) < 120) want = e.angle;
    } else if (e.botState === 'expand') {
      // Curl steadily so the path home closes a fat loop instead of a thin sliver.
      want = b.heading + b.bend * Math.min(1, length / b.preset.cap) + dsin(b.phase * 2.1) * 0.22;
    } else if (b.goal) {
      want = datan2(b.goal.y - e.y, b.goal.x - e.x);
      if (e.botState === 'wander') want += 1.1;
    } else want = e.angle;
    if (e.trail.length > CONFIG.SELF_HIT_IGNORE_SAMPLES) want = this.avoidSelf(e, want);
    g.target[e.id] = wrap(want);
  }

  /** Picks the heading closest to `want` that does not run into the bot's own ribbon. */
  private avoidSelf(e: Entity, want: number): number {
    const last = e.trail.length - CONFIG.SELF_HIT_IGNORE_SAMPLES;
    const clear = (a: number): boolean => {
      for (let d = 18; d <= 72; d += 18) {
        const x = e.x + dcos(a) * d, y = e.y + dsin(a) * d;
        if (this.g.grid.owner(x, y) === e.id) return true;
        for (let i = 3; i < last; i += 2) {
          const dx = e.trail[i].x - x, dy = e.trail[i].y - y;
          if (dx * dx + dy * dy < 24 * 24) return false;
        }
      }
      return true;
    };
    if (clear(want)) return want;
    for (let k = 0.35; k < PI; k += 0.35) {
      if (clear(want + k)) return want + k;
      if (clear(want - k)) return want - k;
    }
    return want;
  }
}
