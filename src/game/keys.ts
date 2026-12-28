import { CONFIG } from './config';
import type { Engine, GameEvent } from './engine';
import { Prng, TAU, dcos, dist, dsin } from './prng';
import type { Vec2 } from './types';

const WALL = 255;

/**
 * Where keys turn up during a match, and when the player wins them. It only ever reads the
 * engine and has its own random stream, so a match plays out the same with or without it.
 */
export class KeyHunt {
  spot: Vec2 | null = null;
  won = 0;
  private readonly rng: Prng;
  private readonly max: number;
  private due: number;
  private holder = 0;       // whose ground the key was on after the last step

  constructor(private readonly eng: Engine, private readonly me: number) {
    const blitz = eng.opts.mode === 'blitz';
    this.rng = new Prng((eng.opts.seed ^ 0x4b4559) >>> 0);
    this.max = blitz ? CONFIG.KEY_MAX_BLITZ : CONFIG.KEY_MAX;
    this.due = blitz ? CONFIG.KEY_FIRST_BLITZ_SEC : CONFIG.KEY_FIRST_SEC;
  }

  /** Call once after each engine step, with that step's events. */
  step(events: GameEvent[] = []): 'appeared' | 'won' | null {
    const { grid, state } = this.eng, now = state.elapsedSec;
    if (this.spot) {
      const owner = grid.owner(this.spot.x, this.spot.y);
      // A boop wins only half the turf, but whoever boops the critter holding the key still gets it.
      const taken = this.holder > 0 && this.holder !== this.me && this.eng.entity(this.me).alive && events.some((v) => v.t === 'kill' && v.by === this.me && v.id === this.holder);
      this.holder = owner === WALL ? 0 : owner;
      if (owner === this.me || taken) {
        this.spot = null; this.won++; this.due = now + CONFIG.KEY_NEXT_SEC;
        return 'won';
      }
      if (owner !== WALL) return null;
      this.spot = null; this.due = now;      // the shrinking wall reached it
    }
    if (this.won >= this.max || now < this.due || !this.eng.entity(this.me).alive) return null;
    this.spot = this.find();
    if (this.spot) { this.holder = grid.owner(this.spot.x, this.spot.y); return 'appeared'; }
    this.due = now + 1;
    return null;
  }

  /** Free ground if there is any, else someone else's turf. Never the player's own. */
  private find(): Vec2 | null {
    const { eng, rng } = this, R = eng.state.arenaRadius - CONFIG.KEY_WALL_GAP, p = eng.entity(this.me);
    let spare: Vec2 | null = null;
    for (let i = 0; i < 40; i++) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * R, at = { x: dcos(a) * r, y: dsin(a) * r };
      if (dist(at.x - p.x, at.y - p.y) < CONFIG.KEY_MIN_DIST * eng.scale) continue;
      const owner = eng.grid.owner(at.x, at.y);
      if (owner === 0) return at;
      if (owner !== this.me && owner !== WALL) spare ??= at;
    }
    return spare;
  }
}
