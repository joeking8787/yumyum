import { CONFIG } from './config';
import { dist } from './prng';
import type { Vec2 } from './types';

const WALL = CONFIG.GRID_CELL_WALL;
/** A fast head can hop over a cell it would only clip by this many px, so such cells count as out of reach. */
const RIM_SKIM = 6;

/** Moves p inside the arena, `inset` px from the rim. Returns true if it was outside. */
export function clampToArena(p: Vec2, radius: number, inset: number): boolean {
  if ((CONFIG.ARENA_SHAPE as string) === 'circle') {
    const d = dist(p.x, p.y), max = radius - inset;
    if (d <= max) return false;
    p.x *= max / d; p.y *= max / d;
    return true;
  }
  const half = CONFIG.ROUNDED_SQUARE_SIZE / 2 * (radius / CONFIG.ARENA_RADIUS_CLASSIC) - inset;
  const r = Math.max(0, CONFIG.ROUNDED_SQUARE_CORNER_R - inset), core = half - r;
  const cx = Math.max(-core, Math.min(core, p.x)), cy = Math.max(-core, Math.min(core, p.y));
  const dx = p.x - cx, dy = p.y - cy, d = dist(dx, dy);
  if (d <= r) return false;
  p.x = cx + dx * r / d; p.y = cy + dy * r / d;
  return true;
}

/** The authoritative owner grid: 0 empty, 1..13 actor, 255 outside the arena. */
export class Grid {
  readonly cells: Uint8Array;
  readonly counts = new Uint32Array(256);
  readonly dirty = new Uint8Array(256);
  /** Per-row change stamp, so a network host can send only rows a guest has not seen. */
  readonly rowStamp: Uint32Array;
  readonly cell: number;
  total = 0;
  stamp = 1;
  private readonly mark: Uint8Array;
  private readonly stack: Int32Array;
  private rim: number[] = [];
  /** Rim cells no head can reliably enter, because heads stop HEAD_RADIUS short of the wall. */
  private readonly beyond: Uint8Array;

  constructor(readonly n: number, readonly extent: number) {
    this.cell = (extent * 2) / n;
    this.cells = new Uint8Array(n * n);
    this.mark = new Uint8Array(n * n);
    this.beyond = new Uint8Array(n * n);
    this.stack = new Int32Array(n * n + 4);
    this.rowStamp = new Uint32Array(n).fill(1);
    this.counts[0] = n * n;
    this.setRadius(extent);
  }

  /** Turns every cell outside `radius` into wall. The arena only ever shrinks. */
  setRadius(radius: number): void {
    const { n, cells } = this, p = { x: 0, y: 0 };
    for (let i = 0; i < n * n; i++) {
      if (cells[i] === WALL) continue;
      p.x = this.cx(i % n); p.y = this.cx((i / n) | 0);
      if (clampToArena(p, radius, 0)) this.set(i, WALL);
    }
    this.total = n * n - this.counts[WALL];
    this.rim = [];
    for (let i = 0; i < n * n; i++) {
      if (cells[i] === WALL) continue;
      const x = i % n;
      if (x === 0 || x === n - 1 || i < n || i >= n * n - n
        || cells[i - 1] === WALL || cells[i + 1] === WALL || cells[i - n] === WALL || cells[i + n] === WALL) {
        this.rim.push(i);
      }
      // Fine grids have two layers of cells between a head's limit and the wall, so look past the rim itself.
      p.x = this.cx(x); p.y = this.cx((i / n) | 0);
      if (!clampToArena(p, radius, CONFIG.HEAD_RADIUS + RIM_SKIM)) continue;
      let reach = false;
      for (const [ox, oy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        p.x = this.cx(x) + ox * this.cell; p.y = this.cx((i / n) | 0) + oy * this.cell;
        if (!clampToArena(p, radius, CONFIG.HEAD_RADIUS + RIM_SKIM)) reach = true;
      }
      this.beyond[i] = reach ? 0 : 1;
    }
  }

  cx(col: number): number { return (col + 0.5) * this.cell - this.extent; }
  col(v: number): number { return Math.max(0, Math.min(this.n - 1, Math.floor((v + this.extent) / this.cell))); }
  owner(x: number, y: number): number { return this.cells[this.col(y) * this.n + this.col(x)]; }
  pct(id: number): number { return this.total ? this.counts[id] / this.total * 100 : 0; }

  set(i: number, id: number): void {
    const old = this.cells[i];
    if (old === id) return;
    this.cells[i] = id;
    this.counts[old]--; this.counts[id]++;
    this.dirty[old] = 1; this.dirty[id] = 1;
    this.rowStamp[(i / this.n) | 0] = this.stamp;
  }

  /** Gives `id` the empty cells of a disc. */
  disc(id: number, x: number, y: number, r: number): void {
    const { n } = this;
    const x0 = this.col(x - r), x1 = this.col(x + r), y0 = this.col(y - r), y1 = this.col(y + r);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const dx = this.cx(gx) - x, dy = this.cx(gy) - y;
      if (dx * dx + dy * dy <= r * r && this.cells[gy * n + gx] === 0) this.set(gy * n + gx, id);
    }
  }

  clear(id: number): void {
    if (!this.counts[id]) return;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === id) this.set(i, 0);
  }

  /** Hands `to` the `share` of `from`'s cells nearest (x, y) and frees the rest. Returns how many moved. */
  transfer(from: number, to: number, share: number, x: number, y: number): number {
    const { n, cells } = this, gx = this.col(x), gy = this.col(y), own: number[] = [];
    for (let i = 0; i < cells.length; i++) if (cells[i] === from) own.push(i);
    const far = (i: number): number => (i % n - gx) ** 2 + (((i / n) | 0) - gy) ** 2;
    if (share < 1) own.sort((a, b) => far(a) - far(b) || a - b);
    const won = Math.ceil(own.length * share);
    own.forEach((i, k) => this.set(i, k < won ? to : 0));
    return won;
  }

  /**
   * Closes a loop: stamps the trail and own turf as barriers, floods the exterior from the
   * rim, and claims the rest. The trail steps side to side only, never corner to corner, because
   * squares that meet at a corner are drawn apart and a strip of them would look dotted.
   * Returns the number of cells gained.
   */
  capture(id: number, trail: readonly Vec2[]): number {
    const { n, cells, mark, stack } = this, size = n * n;
    for (let i = 0; i < size; i++) { const c = cells[i]; mark[i] = c === id || c === WALL ? 1 : 0; }
    for (let i = 0; i < trail.length; i++) {
      const a = trail[Math.max(0, i - 1)], b = trail[i];
      this.line(this.col(a.x), this.col(a.y), this.col(b.x), this.col(b.y));
    }
    // A head can never touch the outermost cells, so a trail along the wall takes them too.
    const near = this.nearRim(trail);
    for (const i of near) mark[i] = 1;

    let top = 0;
    for (const i of this.rim) if (mark[i] === 0) { mark[i] = 2; stack[top++] = i; }
    while (top) top = this.spread(stack[--top], 0, 2, top);

    let gained = 0;
    for (let i = 0; i < size; i++) {
      if (mark[i] !== 2 && cells[i] !== id && cells[i] !== WALL) { this.set(i, id); gained++; }
    }
    return gained + this.absorb(id);
  }

  /** Takes every pocket of at most TINY_ISLAND_ABSORB_CELLS that only `id` (or the wall) surrounds,
   *  and any pocket nobody could ever reach, so a full clear can always hit 100%. */
  private absorb(id: number): number {
    const { cells, mark, stack } = this;
    let gained = 0;
    const small: number[] = [];
    for (let s = 0; s < cells.length; s++) {
      if (mark[s] !== 2) continue;
      let top = 0, count = 0, sealed = true;
      mark[s] = 3; stack[top++] = s; small.length = 0;
      while (top) {
        const i = stack[--top];
        count++;
        sealed &&= this.beyond[i] === 1;
        if (sealed || count <= CONFIG.TINY_ISLAND_ABSORB_CELLS) small.push(i);
        top = this.spread(i, 2, 3, top);
      }
      if (sealed || count <= CONFIG.TINY_ISLAND_ABSORB_CELLS) for (const i of small) { this.set(i, id); gained++; }
    }
    return gained;
  }

  private spread(i: number, from: number, to: number, top: number): number {
    const { n, mark, stack } = this, x = i % n;
    if (x > 0 && mark[i - 1] === from) { mark[i - 1] = to; stack[top++] = i - 1; }
    if (x < n - 1 && mark[i + 1] === from) { mark[i + 1] = to; stack[top++] = i + 1; }
    if (i >= n && mark[i - n] === from) { mark[i - n] = to; stack[top++] = i - n; }
    if (i < n * n - n && mark[i + n] === from) { mark[i + n] = to; stack[top++] = i + n; }
    return top;
  }

  private line(x0: number, y0: number, x1: number, y1: number): void {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.mark[y0 * this.n + x0] = 1;
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; if (e2 <= dx) this.mark[y0 * this.n + x0] = 1; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  private nearRim(trail: readonly Vec2[]): Set<number> {
    const out = new Set<number>(), { n, cells } = this;
    for (const p of trail) {
      const gx = this.col(p.x), gy = this.col(p.y);
      let touches = false;
      for (let y = gy - 1; y <= gy + 1 && !touches; y++) for (let x = gx - 1; x <= gx + 1; x++) {
        if (x < 0 || y < 0 || x >= n || y >= n || cells[y * n + x] === WALL) { touches = true; break; }
      }
      if (!touches) continue;
      for (let y = Math.max(0, gy - 1); y <= Math.min(n - 1, gy + 1); y++)
        for (let x = Math.max(0, gx - 1); x <= Math.min(n - 1, gx + 1); x++) out.add(y * n + x);
    }
    return out;
  }

  /** Closest cell owned by `id`, searched in growing square rings. */
  nearest(id: number, x: number, y: number, maxCells: number): (Vec2 & { d: number }) | null {
    const { n, cells } = this, gx = this.col(x), gy = this.col(y);
    let best = Infinity, bi = -1;
    const test = (cx: number, cy: number): void => {
      if (cx < 0 || cy < 0 || cx >= n || cy >= n || cells[cy * n + cx] !== id) return;
      const d = (cx - gx) * (cx - gx) + (cy - gy) * (cy - gy);
      if (d < best) { best = d; bi = cy * n + cx; }
    };
    for (let r = 0; r <= maxCells; r++) {
      if (r * r > best) break;
      for (let k = -r; k <= r; k++) { test(gx + k, gy - r); test(gx + k, gy + r); test(gx - r, gy + k); test(gx + r, gy + k); }
    }
    return bi < 0 ? null : { x: this.cx(bi % n), y: this.cx((bi / n) | 0), d: Math.sqrt(best) * this.cell };
  }
}
