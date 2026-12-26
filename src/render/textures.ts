import type { Grid } from '../game/grid';
import { Prng } from '../game/prng';
import type { PatternId } from '../game/types';

type Ctx = CanvasRenderingContext2D;
function tile(size: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  draw(el.getContext('2d')!);
  return el;
}

/** Tileable 256 px sheet of folded-paper triangles. It only lightens and darkens, so it works over any colour. */
export function facetTile(): HTMLCanvasElement {
  const S = 256, N = 4, rng = new Prng(77), P: [number, number][] = [];
  for (let i = 0; i < N * N; i++) P.push([rng.range(-0.3, 0.3), rng.range(-0.3, 0.3)]);
  const at = (x: number, y: number): [number, number] => {
    const [jx, jy] = P[((y + N) % N) * N + ((x + N) % N)];
    return [(x + 0.5 + jx) * S / N, (y + 0.5 + jy) * S / N];
  };
  const tone = Array.from({ length: N * N * 2 }, () => rng.range(-1, 1));
  return tile(S, (c) => {
    c.lineWidth = 1.2; c.lineJoin = 'round';
    for (let y = -1; y <= N; y++) for (let x = -1; x <= N; x++) {
      const a = at(x, y), b = at(x + 1, y), d = at(x, y + 1), e = at(x + 1, y + 1);
      const k = (((y + N) % N) * N + ((x + N) % N)) * 2, up = (k / 2) % 2 === 0;
      const tris = up ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      tris.forEach((t, i) => {
        const v = tone[k + i];
        c.beginPath(); t.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath();
        c.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.26})` : `rgba(80,50,90,${-v * 0.055})`;
        c.fill(); c.strokeStyle = 'rgba(255,255,255,.28)'; c.stroke();
      });
    }
  });
}

export function grainTile(): HTMLCanvasElement {
  const rng = new Prng(5);
  return tile(128, (c) => {
    for (let i = 0; i < 240; i++) {
      c.fillStyle = i % 2 ? 'rgba(140,110,80,.055)' : 'rgba(255,255,255,.5)';
      c.fillRect(rng.next() * 128, rng.next() * 128, rng.range(1, 5), 1);
    }
  });
}

/** 48 px tile for a territory pattern. Drawn in plum ink at the caller's alpha. */
export function patternTile(id: PatternId): HTMLCanvasElement | null {
  if (id === 'none') return null;
  return tile(48, (c) => {
    c.strokeStyle = c.fillStyle = '#5A4660'; c.lineWidth = 4;
    const line = (...p: number[]): void => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
    const dot = (x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    const arcs = (up: boolean): void => {
      for (const [x, y] of [[0, 0], [24, 0], [48, 0], [-12, 12], [12, 12], [36, 12], [60, 12], [0, 24], [24, 24], [48, 24], [-12, 36], [12, 36], [36, 36], [60, 36], [0, 48], [24, 48], [48, 48]]) {
        c.beginPath(); c.arc(x, y, 11, up ? Math.PI : 0, up ? 0 : Math.PI); c.stroke();
        if (up) line(x, y - 11, x, y - 3);
      }
    };
    switch (id) {
      case 'dots': dot(12, 12, 5); dot(36, 36, 5); break;
      case 'stripes': line(0, 12, 48, 12); line(0, 36, 48, 36); break;
      case 'diagonal': c.lineWidth = 6; for (const o of [-48, 0, 48]) line(o - 4, 52, o + 52, -4); break;
      case 'hatch': for (let o = -48; o <= 48; o += 16) line(o - 4, 52, o + 52, -4); break;
      case 'crosshatch': c.lineWidth = 3; for (const o of [-48, -24, 0, 24, 48]) { line(o - 4, 52, o + 52, -4); line(o - 4, -4, o + 52, 52); } break;
      case 'grid': c.lineWidth = 3; line(12, 0, 12, 48); line(36, 0, 36, 48); line(0, 12, 48, 12); line(0, 36, 48, 36); break;
      case 'waves': for (const y of [12, 36]) { c.beginPath(); for (let x = -2; x <= 50; x += 2) c.lineTo(x, y + Math.sin(x * Math.PI / 12) * 4); c.stroke(); } break;
      case 'chevrons': for (const y of [4, 28]) for (const x of [0, 24]) line(x, y + 12, x + 12, y, x + 24, y + 12); break;
      case 'hex': c.lineWidth = 3; line(0, 12, 8, 12, 16, 0); line(16, 0, 32, 0, 40, 12, 48, 12); line(40, 12, 32, 24, 16, 24, 8, 12); line(16, 24, 8, 36, 0, 36); line(32, 24, 40, 36, 48, 36); line(8, 36, 16, 48, 32, 48, 40, 36); break;
      case 'scales': c.lineWidth = 3; arcs(false); break;
      case 'feathers': c.lineWidth = 2.5; arcs(true); break;
      case 'sparkle': for (const [x, y, r] of [[12, 14, 9], [36, 36, 6]]) { c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.3 : r, a = i * Math.PI / 4; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); } break;
    }
  });
}

/**
 * Turns the blocky grid region of `id` into smooth outlines. Both sides of a shared border
 * smooth the same points the same way, so neighbours meet without gaps.
 */
export function traceRegion(grid: Grid, id: number): Path2D {
  const { n, cells } = grid, w = n + 1, out = new Uint8Array(w * w), path = new Path2D();
  if (!grid.counts[id]) return path;
  // Bits per vertex: outgoing border edge right 1, down 2, left 4, up 8, with the region on the right.
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    if (cells[i] !== id) continue;
    if (y === 0 || cells[i - n] !== id) out[y * w + x] |= 1;
    if (x === n - 1 || cells[i + 1] !== id) out[y * w + x + 1] |= 2;
    if (y === n - 1 || cells[i + n] !== id) out[(y + 1) * w + x + 1] |= 4;
    if (x === 0 || cells[i - 1] !== id) out[(y + 1) * w + x] |= 8;
  }
  const step = [1, w, -1, -w];
  for (let s = 0; s < out.length; s++) while (out[s]) {
    let v = s, d = 31 - Math.clz32(out[s] & -out[s]);
    let xs: number[] = [], ys: number[] = [];
    do {
      out[v] &= ~(1 << d);
      const nv = v + step[d];
      xs.push(((v % w) + (nv % w)) / 2); ys.push((Math.floor(v / w) + Math.floor(nv / w)) / 2);
      v = nv;
      // Turn right first, so cells touching only at a corner stay separate.
      for (const t of [1, 0, 3]) if (out[v] & (1 << ((d + t) % 4))) { d = (d + t) % 4; break; }
    } while (v !== s || (out[v] & (1 << d)) !== 0);
    const m = xs.length;
    for (let pass = 0; pass < 3; pass++) {
      const ax = xs.slice(), ay = ys.slice();
      for (let i = 0; i < m; i++) { const p = (i + m - 1) % m, q = (i + 1) % m; ax[i] = (xs[p] + xs[i] * 2 + xs[q]) / 4; ay[i] = (ys[p] + ys[i] * 2 + ys[q]) / 4; }
      xs = ax; ys = ay;
    }
    const px = (i: number): number => xs[i % m] * grid.cell - grid.extent, py = (i: number): number => ys[i % m] * grid.cell - grid.extent;
    path.moveTo((px(m - 1) + px(0)) / 2, (py(m - 1) + py(0)) / 2);
    let lx = px(m - 1), ly = py(m - 1);
    for (let i = 0; i < m; i++) {
      const x = px(i), y = py(i), nx = px(i + 1), ny = py(i + 1);
      // Skip points that sit on a straight run.
      if (i < m - 1 && Math.abs((x - lx) * (ny - y) - (y - ly) * (nx - x)) < 1.5) continue;
      path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      lx = x; ly = y;
    }
    path.closePath();
  }
  return path;
}
