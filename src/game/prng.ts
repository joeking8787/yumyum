/** Seeded Mulberry32 PRNG. */
export class Prng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(n: number): number { return Math.floor(this.next() * n); }
  pick<T>(xs: readonly T[]): T { return xs[this.int(xs.length)]; }
}

export const PI = Math.PI;
export const TAU = Math.PI * 2;

/*
 * Browsers may round Math.sin/atan2 differently in the last bit, and one bit is enough to
 * send two simulations down different paths. Ghosts travel between devices, so the
 * simulation uses only + - * / and sqrt, which IEEE 754 defines exactly.
 */
export function dsin(x: number): number {
  x -= Math.floor(x / TAU + 0.5) * TAU;
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const z = x * x;
  return x * (1 - z / 6 * (1 - z / 20 * (1 - z / 42 * (1 - z / 72 * (1 - z / 110 * (1 - z / 156 * (1 - z / 210)))))));
}
export const dcos = (x: number): number => dsin(x + PI / 2);

export function datan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const ax = Math.abs(x), ay = Math.abs(y);
  let t = Math.min(ax, ay) / Math.max(ax, ay);
  t = t / (1 + Math.sqrt(1 + t * t));
  t = t / (1 + Math.sqrt(1 + t * t));
  const z = t * t;
  let a = 4 * t * (1 - z * (1 / 3 - z * (1 / 5 - z * (1 / 7 - z * (1 / 9 - z * (1 / 11 - z / 13))))));
  if (ay > ax) a = PI / 2 - a;
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}
export const dist = (x: number, y: number): number => Math.sqrt(x * x + y * y);
/** Wraps an angle into -PI..PI. */
export const wrap = (a: number): number => a - Math.floor(a / TAU + 0.5) * TAU;

export const quantize = (a: number): number => Math.round((a - Math.floor(a / TAU) * TAU) / TAU * 256) & 255;
export const dequantize = (b: number): number => wrap(b / 256 * TAU);

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
