/* A small QR codec: byte mode, versions 1-40, levels L and M. The decoder exists because iOS Safari has no BarcodeDetector. */
export type Level = 'L' | 'M';
const ECC: Record<Level, number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
};
const BLOCKS: Record<Level, number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
};
const LEVEL_BITS: Record<Level, number> = { L: 1, M: 0 };

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

export interface Matrix { size: number; dark: Uint8Array; }

function rawCodewords(v: number): number {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n >> 3;
}
const dataCodewords = (v: number, l: Level): number => rawCodewords(v) - ECC[l][v] * BLOCKS[l][v];

function alignment(v: number): number[] {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
  for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
  return out;
}

/** Draws every fixed pattern and marks where they are. */
function template(v: number): { m: Matrix; fixed: Uint8Array } {
  const size = v * 4 + 17, dark = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  const put = (x: number, y: number, d: boolean): void => {
    if (x >= 0 && y >= 0 && x < size && y < size) { dark[y * size + x] = d ? 1 : 0; fixed[y * size + x] = 1; }
  };
  for (let i = 0; i < size; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
    const d = Math.max(Math.abs(x), Math.abs(y)); put(cx + x, cy + y, d !== 2 && d !== 4);
  }
  const al = alignment(v), last = al.length - 1;
  al.forEach((cx, i) => al.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }));
  for (const [x, y] of formatCells(size).flat()) put(x, y, false);
  put(8, size - 8, true);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const bits = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), d = ((bits >> i) & 1) === 1; put(a, b, d); put(b, a, d); }
  }
  return { m: { size, dark }, fixed };
}

/** The two copies of the 15 format cells, bit 0 first. */
function formatCells(size: number): [number, number][][] {
  const a: [number, number][] = [], b: [number, number][] = [];
  for (let i = 0; i < 15; i++) {
    a.push(i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8]);
    b.push(i < 8 ? [size - 1 - i, 8] : [8, size - 15 + i]);
  }
  return [a, b];
}
function formatBits(l: Level, mask: number): number {
  const d = (LEVEL_BITS[l] << 3) | mask;
  let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  return ((d << 10) | r) ^ 0x5412;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (_x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

/** Data cells in reading order. */
function* zigzag(size: number, fixed: Uint8Array): Generator<number> {
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - k : k;
      if (!fixed[y * size + x]) yield y * size + x;
    }
  }
}

function parity(data: Uint8Array, n: number): Uint8Array {
  let gen = Uint8Array.of(1);
  for (let i = 0; i < n; i++) {
    const g = new Uint8Array(gen.length + 1);
    for (let j = 0; j < gen.length; j++) { g[j] ^= gen[j]; g[j + 1] ^= mul(gen[j], EXP[i]); }
    gen = g;
  }
  const r = new Uint8Array(n);
  for (const b of data) {
    const f = b ^ r[0];
    r.copyWithin(0, 1); r[n - 1] = 0;
    for (let j = 0; j < n; j++) r[j] ^= mul(gen[j + 1], f);
  }
  return r;
}

export function encodeQr(text: string, level: Level = 'M'): Matrix {
  const bytes = new TextEncoder().encode(text);
  let v = 1;
  while (v <= 40 && dataCodewords(v, level) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v++;
  if (v > 40) throw new Error('Too long for a QR code');
  const cap = dataCodewords(v, level), bits: number[] = [];
  const push = (val: number, n: number): void => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(4, 4); push(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let p = 0xec; bits.length < cap * 8; p ^= 0xfd) push(p, 8);
  const data = new Uint8Array(cap);
  bits.forEach((b, i) => { data[i >> 3] |= b << (7 - (i & 7)); });

  const nb = BLOCKS[level][v], ne = ECC[level][v], raw = rawCodewords(v), short = nb - raw % nb, len = Math.floor(raw / nb) - ne;
  const blocks: Uint8Array[] = [], eccs: Uint8Array[] = [];
  for (let i = 0, o = 0; i < nb; i++) { const n = len + (i < short ? 0 : 1); blocks.push(data.subarray(o, o + n)); eccs.push(parity(blocks[i], ne)); o += n; }
  const all: number[] = [];
  for (let i = 0; i <= len; i++) for (const b of blocks) if (i < b.length) all.push(b[i]);
  for (let i = 0; i < ne; i++) for (const e of eccs) all.push(e[i]);

  const { m, fixed } = template(v), { size, dark } = m, order = [...zigzag(size, fixed)];
  order.forEach((c, i) => { dark[c] = i < all.length * 8 ? (all[i >> 3] >> (7 - (i & 7))) & 1 : 0; });
  const flip = (k: number): void => { for (const c of order) if (MASKS[k](c % size, Math.floor(c / size))) dark[c] ^= 1; };
  const format = (k: number): void => {
    const f = formatBits(level, k);
    for (const copy of formatCells(size)) copy.forEach(([x, y], i) => { dark[y * size + x] = (f >> i) & 1; });
  };
  let best = 0, low = Infinity;
  for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(m); flip(k); if (p < low) { low = p; best = k; } }
  flip(best); format(best);
  return m;
}

function penalty({ size, dark }: Matrix): number {
  let p = 0, total = 0;
  for (const s of [1, size]) for (let i = 0; i < size; i++) {
    let run = 0, prev = -1, hist = 0;
    for (let j = 0; j < size; j++) {
      const d = dark[s === 1 ? i * size + j : j * size + i];
      if (d === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; prev = d; }
      hist = ((hist << 1) | d) & 0x7ff;
      if (j >= 10 && (hist === 0x5d0 || hist === 0x05d)) p += 40;
      if (s === 1) {
        total += d;
        if (i && j && d === dark[i * size + j - 1] && d === dark[(i - 1) * size + j] && d === dark[(i - 1) * size + j - 1]) p += 3;
      }
    }
  }
  return p + Math.floor(Math.abs(total * 20 - size * size * 10) / (size * size)) * 10;
}

export function drawQr(canvas: HTMLCanvasElement, m: Matrix, px: number): void {
  const k = Math.max(2, Math.ceil(px / (m.size + 8))), full = (m.size + 8) * k, ctx = canvas.getContext('2d')!;
  canvas.width = canvas.height = full;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, full, full);
  ctx.fillStyle = '#000';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark[y * m.size + x]) ctx.fillRect((x + 4) * k, (y + 4) * k, k, k);
}

/** Corrects a block in place. Returns false when it is beyond repair. */
function repair(b: Uint8Array, ne: number): boolean {
  const n = b.length, syn = new Uint8Array(ne);
  let bad = false;
  for (let i = 0; i < ne; i++) { let s = 0; for (const v of b) s = mul(s, EXP[i]) ^ v; syn[i] = s; if (s) bad = true; }
  if (!bad) return true;
  // Berlekamp-Massey; polynomials are lowest power first.
  let C = [1], B = [1], L = 0, m = 1, bb = 1;
  for (let i = 0; i < ne; i++) {
    let d = syn[i];
    for (let j = 1; j <= L; j++) d ^= mul(C[j] ?? 0, syn[i - j]);
    if (!d) { m++; continue; }
    const f = mul(d, EXP[255 - LOG[bb]]), T = C.slice();
    B.forEach((c, j) => { C[j + m] = (C[j + m] ?? 0) ^ mul(f, c); });
    for (let j = 0; j < C.length; j++) C[j] ??= 0;
    if (2 * L <= i) { L = i + 1 - L; B = T; bb = d; m = 1; } else m++;
  }
  if (L * 2 > ne) return false;
  const evalAt = (p: number[], x: number): number => { let r = 0; for (let i = p.length - 1; i >= 0; i--) r = mul(r, x) ^ p[i]; return r; };
  const omega: number[] = [];
  for (let i = 0; i < ne; i++) { let v = 0; for (let j = 0; j <= Math.min(i, L); j++) v ^= mul(C[j] ?? 0, syn[i - j]); omega.push(v); }
  let found = 0;
  for (let i = 0; i < n; i++) {
    const inv = EXP[(255 - i) % 255];          // error at power i
    if (evalAt(C, inv)) continue;
    let den = 0;
    for (let j = 1; j < C.length; j += 2) den ^= mul(C[j], EXP[(LOG[inv] * (j - 1)) % 255]);
    if (!den) return false;
    b[n - 1 - i] ^= mul(EXP[i], mul(evalAt(omega, inv), EXP[255 - LOG[den]]));
    found++;
  }
  return found === L;
}

export function decodeMatrix(m: Matrix): string | null {
  const { size } = m, v = (size - 17) / 4, dark = m.dark.slice();
  let level: Level | null = null, mask = 0, near = 4;
  for (const copy of formatCells(size)) {
    let f = 0;
    copy.forEach(([x, y], i) => { f |= dark[y * size + x] << i; });
    for (const l of ['L', 'M'] as Level[]) for (let k = 0; k < 8; k++) {
      let d = formatBits(l, k) ^ f, n = 0;
      while (d) { n += d & 1; d >>= 1; }
      if (n < near) { near = n; level = l; mask = k; }
    }
  }
  if (!level) return null;
  const raw = rawCodewords(v), all = new Uint8Array(raw), { fixed } = template(v);
  let i = 0;
  for (const c of zigzag(size, fixed)) {
    if (i >= raw * 8) break;
    if (dark[c] ^ (MASKS[mask](c % size, Math.floor(c / size)) ? 1 : 0)) all[i >> 3] |= 128 >> (i & 7);
    i++;
  }
  const nb = BLOCKS[level][v], ne = ECC[level][v], short = nb - raw % nb, len = Math.floor(raw / nb) - ne;
  const blocks = Array.from({ length: nb }, (_, k) => new Uint8Array(len + (k < short ? 0 : 1) + ne));
  let o = 0;
  for (let j = 0; j <= len; j++) blocks.forEach((b) => { if (j < b.length - ne) b[j] = all[o++]; });
  for (let j = 0; j < ne; j++) blocks.forEach((b) => { b[b.length - ne + j] = all[o++]; });
  const data: number[] = [];
  for (const b of blocks) { if (!repair(b, ne)) return null; data.push(...b.subarray(0, b.length - ne)); }
  if (data[0] >> 4 !== 4) return null;
  const nib = (k: number): number => ((data[k] & 15) << 4) | (data[k + 1] >> 4);
  const wide = v >= 10, count = wide ? (nib(0) << 8) | nib(1) : nib(0), start = wide ? 2 : 1;
  if (count + start >= data.length) return null;
  return new TextDecoder().decode(Uint8Array.from({ length: count }, (_, k) => nib(start + k)));
}

interface Finder { x: number; y: number; m: number; n: number; }

/** Dark/light by comparing each pixel with its neighbourhood, which copes with dim or uneven light. */
function binarize(gray: Uint8Array, w: number, h: number): Uint8Array {
  const sum = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h), r = Math.max(8, Math.round(Math.min(w, h) / 12));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += gray[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const s = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
    out[y * w + x] = gray[y * w + x] * (x1 - x0) * (y1 - y0) < s * 0.93 ? 1 : 0;
  }
  return out;
}

const ratio = (r: number[]): number => {
  const m = (r[0] + r[1] + r[2] + r[3] + r[4]) / 7;
  return m >= 1 && [0, 1, 3, 4].every((i) => Math.abs(r[i] - m) < m * 0.6 + 0.5) && Math.abs(r[2] - 3 * m) < m * 1.2 + 0.5 ? m : 0;
};

function finders(b: Uint8Array, w: number, h: number): Finder[] {
  const found: Finder[] = [];
  /** Measures the 1:1:3:1:1 runs through (x, y) in one direction; returns [centre offset, module]. */
  const cross = (x: number, y: number, dx: number, dy: number): [number, number] | null => {
    const at = (k: number): number => { const px = x + dx * k, py = y + dy * k; return px < 0 || py < 0 || px >= w || py >= h ? -1 : b[py * w + px]; };
    if (at(0) !== 1) return null;
    const r = [0, 0, 0, 0, 0];
    let k = 0, j = 0;
    while (at(k) === 1) { k++; r[2]++; } const e = k; while (at(k) === 0) { k++; r[3]++; } while (at(k) === 1) { k++; r[4]++; }
    while (at(j - 1) === 1) { j--; r[2]++; } const s = j; while (at(j - 1) === 0) { j--; r[1]++; } while (at(j - 1) === 1) { j--; r[0]++; }
    const m = ratio(r);
    return m ? [(s + e - 1) / 2, m] : null;
  };
  for (let y = 0; y < h; y += 2) {
    const runs = [0, 0, 0, 0, 0];
    let cur = 0, n = 0;
    for (let x = 0; x <= w; x++) {
      const c = x < w ? b[y * w + x] : 1 - cur;
      if (c === cur) { n++; continue; }
      runs.shift(); runs.push(n); n = 1;
      if (cur === 1 && ratio(runs)) {
        const cx = Math.round(x - runs[4] - runs[3] - runs[2] / 2 - 0.5), v = cross(cx, y, 0, 1);
        if (v) {
          const cy = Math.round(y + v[0]), hz = cross(cx, cy, 1, 0);
          if (hz) {
            const fx = cx + hz[0], fy = y + v[0], m = (hz[1] + v[1]) / 2, near = found.find((f) => Math.abs(f.x - fx) < m * 3 && Math.abs(f.y - fy) < m * 3);
            if (near) { near.x = (near.x * near.n + fx) / (near.n + 1); near.y = (near.y * near.n + fy) / (near.n + 1); near.m = (near.m * near.n + m) / (near.n + 1); near.n++; }
            else found.push({ x: fx, y: fy, m, n: 1 });
          }
        }
      }
      cur = c;
    }
  }
  return found.sort((p, q) => q.n - p.n).slice(0, 7);
}

/** Solves the 3x3 perspective map taking four grid points to four image points. */
function homography(src: number[][], dst: number[][]): number[] {
  const A: number[][] = [];
  src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / (A[c][c] || 1e-9); for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return [...A.map((r, i) => r[8] / (r[i] || 1e-9)), 1];
}

/** Finds and reads one QR code in an RGBA image. */
export function scanQr(rgba: Uint8ClampedArray, w: number, h: number): string | null {
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
  const b = binarize(gray, w, h), f = finders(b, w, h), sets: { s: number; c: Finder[] }[] = [];
  const d = (p: Finder, q: Finder): number => Math.hypot(p.x - q.x, p.y - q.y);
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) for (let k = j + 1; k < f.length; k++) {
    const t = [f[i], f[j], f[k]], sides = [d(t[1], t[2]), d(t[0], t[2]), d(t[0], t[1])], big = sides.indexOf(Math.max(...sides));
    const tl = t[big], [p, q] = t.filter((_, n) => n !== big), a = d(tl, p), c = d(tl, q);
    const s = Math.abs(a - c) / Math.max(a, c) + Math.abs(sides[big] - Math.hypot(a, c)) / sides[big] + (Math.max(...t.map((z) => z.m)) / Math.min(...t.map((z) => z.m)) - 1) * 0.5;
    if (s > 0.9) continue;
    sets.push({ s, c: (p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x) > 0 ? [tl, p, q] : [tl, q, p] });
  }
  sets.sort((p, q) => p.s - q.s);
  const px = (x: number, y: number): number => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= w || j >= h ? 0 : b[j * w + i]; };
  for (const { c: [tl, tr, bl] } of sets.slice(0, 4)) {
    // A rotated code's row runs are stretched, so measure modules along the edge itself.
    const lean = Math.atan2(tr.y - tl.y, tr.x - tl.x), stretch = Math.max(Math.abs(Math.cos(lean)), Math.abs(Math.sin(lean)));
    const mod = (tl.m + tr.m + bl.m) / 3 * stretch, guess = Math.round(((d(tl, tr) + d(tl, bl)) / 2 / mod + 7 - 17) / 4);
    for (const dv of [0, 1, -1, 2, -2, 3, -3]) {
      const v = guess + dv;
      if (v < 1 || v > 40) continue;
      const size = v * 4 + 17, n = size - 7;
      const ux = (tr.x - tl.x) / n, uy = (tr.y - tl.y) / n, vx = (bl.x - tl.x) / n, vy = (bl.y - tl.y) / n;
      // Hunt for the last alignment pattern near where a flat code would have it. A tilted code
      // moves and resizes it, so score three scales and keep the few best distinct spots.
      const spots: { q: number; r: number; s: number }[] = [];
      if (v >= 2) {
        const reach = Math.min(14, 3 + n * 0.25);
        for (let r = -reach; r <= reach; r += 0.4) for (let s = -reach; s <= reach; s += 0.4) for (const k of [1, 0.82, 1.2]) {
          let miss = 0;
          for (let y = -2; y <= 2 && miss < 5; y++) for (let x = -2; x <= 2; x++) {
            const gx = n - 3 + r + x * k, gy = n - 3 + s + y * k;
            if (px(tl.x + ux * gx + vx * gy, tl.y + uy * gx + vy * gy) !== (Math.max(Math.abs(x), Math.abs(y)) !== 1 ? 1 : 0)) miss++;
          }
          if (miss >= 5) continue;
          const q = miss + Math.hypot(r, s) * 0.05, same = spots.find((z) => Math.hypot(z.r - r, z.s - s) < 1.5);
          if (!same) spots.push({ q, r, s }); else if (q < same.q) { same.q = q; same.r = r; same.s = s; }
        }
        spots.sort((x, y) => x.q - y.q);
      }
      const tries = spots.slice(0, 5).map((z) => ({ c: n - 3, gx: n - 3 + z.r, gy: n - 3 + z.s }));
      tries.push({ c: n, gx: n, gy: n });
      for (const { c, gx: ax, gy: ay } of tries) {
      const H = homography([[0, 0], [n, 0], [0, n], [c, c]], [[tl.x, tl.y], [tr.x, tr.y], [bl.x, bl.y], [tl.x + ux * ax + vx * ay, tl.y + uy * ax + vy * ay]]);
      const dark = new Uint8Array(size * size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = x - 3, gy = y - 3, z = H[6] * gx + H[7] * gy + 1;
        dark[y * size + x] = px((H[0] * gx + H[1] * gy + H[2]) / z, (H[3] * gx + H[4] * gy + H[5]) / z);
      }
      const text = decodeMatrix({ size, dark });
      if (text) return text;
      }
    }
  }
  return null;
}
