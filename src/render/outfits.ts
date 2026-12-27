import type { OutfitId } from '../meta/outfits';

/** A flat paper facet: its colour, then x and y for each corner. */
type Facet = [color: string, ...xy: number[]];

/** A cut-paper disc in two shades, lit from the top left. */
function disc(x: number, y: number, r: number, light: string, dark: string, n = 8): Facet[] {
  const ring = Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const lower = ring.filter((_, i) => i < n / 2);
  return [[light, ...ring.flat()], [dark, ...lower.flat()]];
}
function star(x: number, y: number, r: number, light: string, dark: string): Facet[] {
  const p = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.5 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
  return [[light, ...p.flat()], [dark, x, y, ...p.slice(2, 6).flat()]];
}
const flower = (x: number, y: number, r: number, light: string, dark: string): Facet[] => [
  ...Array.from({ length: 5 }, (_, i) => { const a = i / 5 * Math.PI * 2 - Math.PI / 2; return disc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.52, light, dark, 6); }).flat(),
  ...disc(x, y, r * 0.36, '#FFE08A', '#F2B53C', 6),
];

/** Each sits on the same anchor as the crown: (0, 0) is just above the head, and about y = 0.3 is the hairline. */
const ART: Record<OutfitId, Facet[]> = {
  acorn: [
    ['#8A5F43', -0.07, -0.3, -0.03, -0.66, 0.13, -0.7, 0.1, -0.3],
    ['#C08A5E', -0.66, 0.1, -0.44, -0.26, 0, -0.42, 0, 0.12], ['#A87350', 0, -0.42, 0.44, -0.26, 0.66, 0.1, 0, 0.12],
    ['#D7A679', -0.66, 0.1, -0.44, -0.26, -0.2, 0.1], ['#93613F', 0.66, 0.1, 0.44, -0.26, 0.26, 0.1],
    ['#B67F55', -0.78, 0.08, 0, 0.02, 0, 0.32, -0.68, 0.28], ['#96643F', 0, 0.02, 0.78, 0.08, 0.68, 0.28, 0, 0.32],
  ],
  flower: [
    ['#8CCB9B', -0.72, 0.2, 0, 0, 0, 0.18, -0.68, 0.36], ['#6FB183', 0, 0, 0.72, 0.2, 0.68, 0.36, 0, 0.18],
    ...flower(-0.58, 0.16, 0.25, '#D9C2FA', '#BFA2EC'), ...flower(0.58, 0.16, 0.25, '#A9DBFF', '#83BFEA'),
    ...flower(-0.3, 0, 0.27, '#FFF3C4', '#FFE08A'), ...flower(0.3, 0, 0.27, '#FFC9A8', '#F7A883'), ...flower(0, -0.08, 0.31, '#FFB3CC', '#F58BAF'),
  ],
  explorer: [
    ['#EBD3A0', -0.52, 0.12, -0.42, -0.4, -0.08, -0.5, 0, 0.12], ['#D8BB82', 0, 0.12, -0.08, -0.5, 0.36, -0.44, 0.52, 0.12],
    ['#F6E5BD', -0.52, 0.12, -0.42, -0.4, -0.24, 0.12], ['#8A5F43', -0.53, 0.12, -0.49, -0.08, 0.47, -0.08, 0.53, 0.12],
    ['#E2C68D', -1.02, 0.14, -0.5, 0.06, 0, 0.1, 0, 0.32, -0.6, 0.28], ['#CBAA6E', 0, 0.1, 0.5, 0.06, 1.02, 0.14, 0.6, 0.28, 0, 0.32],
  ],
  ninja: [
    ['#C94F62', 0.72, 0.42, 1.3, 0.18, 1.18, 0.42], ['#A93C50', 0.72, 0.44, 1.22, 0.78, 0.98, 0.84],
    ['#E8697B', -0.74, 0.3, 0, 0.22, 0, 0.48, -0.86, 0.56], ['#D25468', 0, 0.22, 0.74, 0.3, 0.86, 0.56, 0, 0.48],
    ['#DDE3EE', -0.26, 0.22, 0.26, 0.22, 0.26, 0.48, -0.26, 0.48], ['#B9C2D4', 0.26, 0.22, 0.26, 0.48, -0.26, 0.48],
  ],
  viking: [
    ['#FFF6E0', -0.56, 0.08, -1.08, -0.1, -1.12, -0.72, -0.86, -0.32, -0.5, -0.2], ['#E6D3AE', -0.56, 0.08, -1.08, -0.1, -0.86, -0.32],
    ['#F3E3C2', 0.56, 0.08, 1.08, -0.1, 1.12, -0.72, 0.86, -0.32, 0.5, -0.2], ['#D8C197', 0.56, 0.08, 1.08, -0.1, 0.86, -0.32],
    ['#C3CBDB', -0.62, 0.14, -0.42, -0.34, 0, -0.54, 0, 0.14], ['#A3ADC2', 0, 0.14, 0, -0.54, 0.42, -0.34, 0.62, 0.14], ['#DDE3EE', -0.62, 0.14, -0.42, -0.34, -0.2, 0.14],
    ['#F2B53C', -0.1, 0.1, 0, -0.6, 0.1, 0.1], ['#FFD66B', -0.7, 0.08, 0, 0.04, 0, 0.3, -0.66, 0.3], ['#F2B53C', 0, 0.04, 0.7, 0.08, 0.66, 0.3, 0, 0.3],
  ],
  jester: [
    ['#C3A4F5', -0.6, 0.12, -0.5, -0.4, -1.06, -0.5, -1.0, -0.2, -0.82, -0.18], ['#A583E0', -0.5, -0.4, -0.05, 0.12, -0.6, 0.12],
    ['#7FD6B4', 0.6, 0.12, 0.5, -0.4, 1.06, -0.5, 1.0, -0.2, 0.82, -0.18], ['#5DBB97', 0.5, -0.4, 0.05, 0.12, 0.6, 0.12],
    ['#FF93B8', -0.36, 0.12, 0, -0.86, 0, 0.12], ['#E5729B', 0, -0.86, 0.36, 0.12, 0, 0.12],
    ...disc(-1.04, -0.3, 0.14, '#FFE08A', '#F2B53C'), ...disc(1.04, -0.3, 0.14, '#FFE08A', '#F2B53C'), ...disc(0, -0.88, 0.14, '#FFE08A', '#F2B53C'),
    ['#FFE9A3', -0.68, 0.08, 0, 0.04, 0, 0.3, -0.64, 0.3], ['#FFD257', 0, 0.04, 0.68, 0.08, 0.64, 0.3, 0, 0.3],
  ],
  goggles: [
    ['#7A5A4E', -0.72, 0.16, 0.72, 0.16, 0.82, 0.38, -0.82, 0.38],
    ...disc(-0.31, 0.2, 0.31, '#FFD66B', '#F2B53C'), ...disc(0.31, 0.2, 0.31, '#FFD66B', '#E5A52F'),
    ...disc(-0.31, 0.2, 0.21, '#BDEBFF', '#7CC4EE'), ...disc(0.31, 0.2, 0.21, '#A9E1FB', '#6AB4E2'),
    ['#FFFFFF', -0.42, 0.2, -0.3, 0.06, -0.24, 0.08, -0.38, 0.24], ['#FFFFFF', 0.2, 0.2, 0.32, 0.06, 0.38, 0.08, 0.24, 0.24],
  ],
  antenna: [
    ['#8E7BB8', -0.22, 0.14, -0.5, -0.5, -0.42, -0.54, -0.12, 0.14], ['#7A67A6', 0.22, 0.14, 0.5, -0.5, 0.42, -0.54, 0.12, 0.14],
    ...star(-0.5, -0.66, 0.31, '#FFE08A', '#F2B53C'), ...star(0.5, -0.66, 0.31, '#FFE08A', '#F2B53C'),
    ['#B99CF2', -0.7, 0.3, -0.46, 0.08, 0, 0.02, 0, 0.18, -0.4, 0.22, -0.62, 0.38], ['#9A7CDA', 0, 0.02, 0.46, 0.08, 0.7, 0.3, 0.62, 0.38, 0.4, 0.22, 0, 0.18],
  ],
  wizard: [
    ['#7F8FE8', -0.5, 0.12, -0.2, -0.5, 0, 0.12], ['#6A78D1', 0, 0.12, -0.2, -0.5, 0.22, -1.06, 0.3, -0.5, 0.5, 0.12], ['#5461B5', 0.5, 0.12, 0.3, -0.5, 0.16, 0.12],
    ...star(0.02, -0.3, 0.2, '#FFE9A3', '#FFD257'),
    ['#FFD66B', -0.52, 0.12, -0.45, -0.02, 0.46, -0.02, 0.52, 0.12],
    ['#8C9BF0', -0.98, 0.18, -0.5, 0.06, 0, 0.1, 0, 0.32, -0.6, 0.3], ['#6573CC', 0, 0.1, 0.5, 0.06, 0.98, 0.18, 0.6, 0.3, 0, 0.32],
  ],
};

/** Paper headwear, placed like the crown. Drawn beneath the eyes, so it can never cover them. */
export function drawOutfit(ctx: CanvasRenderingContext2D, id: OutfitId): void {
  const art = ART[id];
  const trace = (f: Facet): void => {
    ctx.moveTo(f[1] as number, f[2] as number);
    for (let i = 3; i < f.length; i += 2) ctx.lineTo(f[i] as number, f[i + 1] as number);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const f of art) trace(f);
  ctx.strokeStyle = '#7A6280'; ctx.lineWidth = 0.24; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.13; ctx.stroke();
  for (const f of art) { ctx.beginPath(); trace(f); ctx.fillStyle = f[0]; ctx.fill(); }
}
