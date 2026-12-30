import { CONFIG } from './config';
import { clampToArena } from './grid';
import { Prng, TAU, dcos, dist, dsin } from './prng';
import type { Engine } from './engine';
import type { Entity, PowerupId, Vec2 } from './types';

export const POWERUPS: Record<PowerupId, string> = { bubble: 'Bubble', zoom: 'Zoomy Snack', jam: 'Jam Splat' };
const KINDS = Object.keys(POWERUPS) as PowerupId[];

export interface Parcel extends Vec2 { kind: PowerupId; }
/** A blob of jam. `left` is the seconds until it dries up. */
export interface Jam extends Vec2 { by: number; left: number; }

const near = (a: Vec2, b: Vec2, r: number): boolean => dist(a.x - b.x, a.y - b.y) < r;

/** Empties a critter's hands and wears off everything acting on it. */
export function clearPowers(e: Entity): void { e.held = null; e.bubbleSec = e.zoomSec = e.jamFrozenSec = e.jamSlowSec = 0; }

/** Battle's snack parcels and what they do. Part of the simulation, so it is as deterministic as the engine. */
export class Powerups {
  parcels: Parcel[] = [];
  jams: Jam[] = [];
  private readonly rng: Prng;
  private readonly pressed = new Set<number>();
  private due: number = CONFIG.BATTLE_PARCEL_FIRST_SEC;

  constructor(private readonly eng: Engine) { this.rng = new Prng((eng.opts.seed ^ 0x42415454) >>> 0); }

  press(id: number): void { this.pressed.add(id); }

  /** Before the critters move. Presses land on the 10 Hz steering clock, so a replay could store them beside the headings. */
  before(sample: boolean, dt: number): void {
    for (const e of this.eng.state.entities) {
      e.bubbleSec = Math.max(0, e.bubbleSec - dt); e.zoomSec = Math.max(0, e.zoomSec - dt);
      e.jamFrozenSec = Math.max(0, e.jamFrozenSec - dt); e.jamSlowSec = Math.max(0, e.jamSlowSec - dt);
    }
    if (!sample) return;
    for (const e of this.eng.state.entities) if (this.pressed.has(e.id) && e.alive && e.held) this.fire(e, e.held);
    this.pressed.clear();
  }

  private fire(e: Entity, kind: PowerupId): void {
    e.held = null;
    if (kind === 'bubble') e.bubbleSec = CONFIG.BATTLE_BUBBLE_SEC;
    else if (kind === 'zoom') e.zoomSec = CONFIG.BATTLE_ZOOM_SEC;
    else for (let i = 1; i <= CONFIG.BATTLE_JAM_BLOBS; i++) {
      const d = i * CONFIG.BATTLE_JAM_GAP_PX, at = { x: e.x - dcos(e.angle) * d, y: e.y - dsin(e.angle) * d };
      clampToArena(at, this.eng.state.arenaRadius, CONFIG.BATTLE_JAM_SIZE_PX / 2);
      this.jams.push({ ...at, by: e.id, left: CONFIG.BATTLE_JAM_SEC });
    }
    this.eng.events.push({ t: 'use', id: e.id, kind, x: e.x, y: e.y });
  }

  /** After the critters have moved. */
  after(dt: number): void {
    const { eng } = this, now = eng.state.elapsedSec;
    for (const j of this.jams) j.left -= dt;
    this.jams = this.jams.filter((j) => j.left > 0);
    for (const e of eng.state.entities) {
      if (!e.alive) continue;
      if (!e.held) {
        const i = this.parcels.findIndex((p) => near(p, e, CONFIG.BATTLE_PICKUP_PX));
        if (i >= 0) { e.held = this.parcels.splice(i, 1)[0].kind; eng.events.push({ t: 'pickup', id: e.id, kind: e.held }); }
      }
      // One splat at a time: driving on through the same jam doesn't freeze anyone twice.
      if (e.jamSlowSec > 0) continue;
      const jam = this.jams.find((j) => j.by !== e.id && near(j, e, CONFIG.BATTLE_JAM_SIZE_PX / 2 + CONFIG.HEAD_RADIUS));
      if (jam) { e.jamFrozenSec = CONFIG.BATTLE_JAM_FREEZE_SEC; e.jamSlowSec = CONFIG.BATTLE_JAM_SLOW_SEC; eng.events.push({ t: 'jammed', id: e.id, by: jam.by }); }
    }
    if (now >= this.due) this.drop(now);
  }

  private drop(now: number): void {
    if (this.parcels.length < CONFIG.BATTLE_PARCEL_MAX) {
      const at = this.find();
      if (!at) { this.due = now + 1; return; }
      const parcel = { ...at, kind: this.rng.pick(KINDS) };
      this.parcels.push(parcel);
      this.eng.events.push({ t: 'parcel', ...parcel });
    }
    this.due = now + this.rng.range(CONFIG.BATTLE_PARCEL_GAP_MIN_SEC, CONFIG.BATTLE_PARCEL_GAP_MAX_SEC);
  }

  private find(): Vec2 | null {
    const { eng, rng } = this, { state, grid } = eng, R = state.arenaRadius - CONFIG.BATTLE_PARCEL_WALL_CELLS * grid.cell;
    const top = eng.finalLap ? eng.ranking()[0] : null;
    for (let i = 0; i < 60; i++) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * R, at = { x: dcos(a) * r, y: dsin(a) * r };
      if (state.entities.some((e) => e.alive && near(e, at, CONFIG.BATTLE_PARCEL_CRITTER_GAP_PX))) continue;
      if (top && (grid.owner(at.x, at.y) === top.id || near(top, at, CONFIG.BATTLE_FINAL_LAP_GAP_PX * eng.scale))) continue;
      return at;
    }
    return null;
  }
}
