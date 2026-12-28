import { shade } from './creatures';

type Ctx = CanvasRenderingContext2D;
type Pt = [x: number, y: number];

export const SKINS = [['Porcelain', '#FFE0C7'], ['Sand', '#F2C39B'], ['Honey', '#D99A6C'], ['Chestnut', '#A86B45'], ['Cocoa', '#70442F'], ['Mint', '#A8E6CF'], ['Lavender', '#D4BBF9'], ['Sky', '#9CD6FF'], ['Pink', '#FFA8C5']] as const;
export const HAIRS = [['Plum black', '#3B2D42'], ['Brown', '#6B4530'], ['Caramel', '#B5713C'], ['Gold', '#F2C14E'], ['Ginger', '#E2683C'], ['Pink', '#FF86B0'], ['Blue', '#5C9FE0'], ['Silver', '#C9CCDA']] as const;
export const BACKDROPS = [['Butter', '#FFF0A5'], ['Peach', '#FFC4A3'], ['Mint', '#A8E6CF'], ['Sky', '#9CD6FF'], ['Lavender', '#D4BBF9'], ['Berry', '#FFA8C5'], ['Sage', '#B8D8BA'], ['Paper', '#FFFDF8']] as const;
/** What a screen reader calls each option. */
export const OPTION_NAMES = {
  shape: ['Round face', 'Square face', 'Long face', 'Pointed face', 'Wide face'],
  eyes: ['Bright eyes', 'Happy eyes', 'Wink', 'Wide eyes', 'Glasses', 'Starry eyes'],
  mouth: ['Smile', 'Laugh', 'Surprise', 'Straight mouth', 'Tongue out', 'Smirk'],
  hair: ['No hair', 'Short hair', 'Spiky hair', 'Bob', 'Bun', 'Curls', 'Pigtails', 'Side sweep'],
} as const;

const HEADS: Pt[][] = [
  [[-0.36, -0.58], [0.36, -0.58], [0.6, -0.2], [0.56, 0.25], [0.28, 0.6], [-0.28, 0.6], [-0.56, 0.25], [-0.6, -0.2]],
  [[-0.55, -0.55], [0.55, -0.55], [0.58, 0.4], [0.42, 0.56], [-0.42, 0.56], [-0.58, 0.4]],
  [[-0.3, -0.6], [0.3, -0.6], [0.48, -0.2], [0.44, 0.35], [0.2, 0.7], [-0.2, 0.7], [-0.44, 0.35], [-0.48, -0.2]],
  [[-0.5, -0.55], [0.5, -0.55], [0.6, -0.1], [0, 0.72], [-0.6, -0.1]],
  [[-0.45, -0.5], [0.45, -0.5], [0.7, 0], [0.6, 0.4], [0.35, 0.55], [-0.35, 0.55], [-0.6, 0.4], [-0.7, 0]],
];
/** The hair in front of each head. Curls (5) are drawn as circles. */
const FRONT: Record<number, Pt[]> = {
  1: [[-0.62, -0.12], [-0.56, -0.58], [0, -0.8], [0.56, -0.58], [0.62, -0.12], [0.4, -0.36], [-0.4, -0.36]],
  2: [[-0.62, -0.1], [-0.78, -0.5], [-0.45, -0.5], [-0.4, -0.86], [-0.1, -0.62], [0.12, -0.95], [0.28, -0.6], [0.6, -0.8], [0.55, -0.42], [0.76, -0.3], [0.6, -0.1], [0.4, -0.34], [-0.4, -0.34]],
  3: [[-0.66, 0], [-0.56, -0.62], [0, -0.82], [0.56, -0.62], [0.66, 0], [0.46, -0.26], [-0.46, -0.26]],
  4: [[-0.6, -0.12], [-0.5, -0.58], [0, -0.74], [0.5, -0.58], [0.6, -0.12], [0, -0.46]],
  6: [[-0.62, -0.1], [-0.5, -0.62], [0, -0.76], [0.5, -0.62], [0.62, -0.1], [0.08, -0.5], [0, -0.3], [-0.08, -0.5]],
  7: [[-0.62, -0.05], [-0.62, -0.6], [-0.1, -0.86], [0.5, -0.7], [0.66, -0.1], [0.5, -0.38], [-0.2, -0.22], [-0.5, -0.32]],
};
const CURLS: Pt[] = [[-0.56, -0.25], [-0.5, -0.52], [-0.24, -0.68], [0.05, -0.72], [0.32, -0.64], [0.52, -0.46], [0.58, -0.2]];
const DARK = '#3B2D42', TONGUE = '#FF7F96';

function poly(c: Ctx, p: Pt[], fill?: string): void {
  c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function blob(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fillStyle = fill; c.fill();
}
function stroke(c: Ctx, width: number, path: () => void): void {
  c.beginPath(); path(); c.strokeStyle = DARK; c.lineWidth = width; c.stroke();
}

function drawEyes(c: Ctx, kind: number): void {
  const y = 0.02;
  for (const s of [-1, 1]) {
    const x = s * 0.23;
    if (kind === 1) stroke(c, 0.07, () => c.arc(x, y + 0.04, 0.09, Math.PI, 0));
    else if (kind === 2 && s > 0) stroke(c, 0.07, () => { c.moveTo(x - 0.1, y); c.lineTo(x + 0.1, y); });
    else if (kind === 3) { blob(c, x, y, 0.17, 0.17, '#fff'); blob(c, x, y, 0.09, 0.09, DARK); }
    else if (kind === 5) {
      poly(c, Array.from({ length: 10 }, (_, i): Pt => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.08 : 0.18; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), '#F2A51E');
      c.strokeStyle = DARK; c.lineWidth = 0.03; c.stroke();
    } else {
      blob(c, x, y, 0.085, 0.115, DARK); blob(c, x - 0.025, y - 0.045, 0.035, 0.035, '#fff');
      if (kind === 4) stroke(c, 0.055, () => c.arc(x, y, 0.2, 0, 7));
    }
  }
  if (kind === 4) stroke(c, 0.055, () => { c.moveTo(-0.04, y); c.lineTo(0.04, y); });
}

function drawMouth(c: Ctx, kind: number): void {
  const m = 0.3, W = 0.065;
  if (kind === 0) stroke(c, W, () => c.arc(0, m - 0.03, 0.13, 0.3, Math.PI - 0.3));
  else if (kind === 1) { c.beginPath(); c.arc(0, m - 0.02, 0.16, 0, Math.PI); c.fillStyle = DARK; c.fill(); blob(c, 0, m + 0.09, 0.08, 0.04, TONGUE); }
  else if (kind === 2) blob(c, 0, m + 0.05, 0.07, 0.09, DARK);
  else if (kind === 3) stroke(c, W, () => { c.moveTo(-0.1, m + 0.05); c.lineTo(0.1, m + 0.05); });
  else if (kind === 4) { stroke(c, W, () => c.arc(0, m - 0.03, 0.14, 0.2, Math.PI - 0.2)); blob(c, 0.05, m + 0.15, 0.065, 0.09, TONGUE); }
  else stroke(c, W, () => { c.moveTo(-0.12, m + 0.06); c.quadraticCurveTo(0.04, m + 0.12, 0.14, m - 0.02); });
}

/** Draws a face code inside a circle of radius 1. `ring` is the turf colour it belongs to. */
export function drawFace(c: Ctx, face: string, ring?: string): void {
  const [shape, skin, eyes, mouth, hair, hairColour, background] = [...face].map(Number);
  const tone = SKINS[skin][1], locks = HAIRS[hairColour][1], back = BACKDROPS[background][1], head = HEADS[shape];
  c.save(); c.lineJoin = c.lineCap = 'round';
  blob(c, 0, 0, 1, 1, ring ?? '#fff');
  if (ring) blob(c, 0, 0, 0.84, 0.84, '#fff');
  c.beginPath(); c.arc(0, 0, ring ? 0.8 : 0.88, 0, 7); c.fillStyle = back; c.fill(); c.clip();
  poly(c, [[-1, -1], [0.5, -1], [-1, 0.6]], 'rgba(255,255,255,.3)');
  c.translate(0, 0.12); c.scale(0.95, 0.95);

  if (hair === 3) poly(c, [[-0.62, -0.6], [0, -0.86], [0.62, -0.6], [0.8, 0.5], [0.5, 0.62], [-0.5, 0.62], [-0.8, 0.5]], locks);
  if (hair === 4) blob(c, 0, -0.76, 0.24, 0.24, locks);
  if (hair === 6) for (const s of [-1, 1]) poly(c, [[s * 0.5, -0.4], [s * 0.95, -0.3], [s * 0.88, 0.4], [s * 0.62, 0.2]], locks);

  poly(c, head.map(([x, y]): Pt => [x + 0.03, y + 0.06]), 'rgba(90,70,96,.25)');
  poly(c, head, tone);
  c.save(); c.clip();
  poly(c, [[-1, -1], [0.2, -1], [-1, 0.7]], 'rgba(255,255,255,.28)'); poly(c, [[1, -0.1], [1, 1], [-0.3, 1]], 'rgba(78,40,60,.1)');
  c.restore();
  // A mint face on a mint background would vanish without an edge.
  if (tone === back) { poly(c, head); c.strokeStyle = shade(tone, -0.3); c.lineWidth = 0.05; c.stroke(); }

  const front = FRONT[hair] as Pt[] | undefined;
  if (front) { poly(c, front, locks); c.save(); c.clip(); poly(c, [[-1, -1], [0, -1], [-0.5, 0.2], [-1, 0.2]], 'rgba(255,255,255,.2)'); c.restore(); }
  if (hair === 5) for (const [x, y] of CURLS) blob(c, x, y, 0.2, 0.2, locks);

  for (const s of [-1, 1]) blob(c, s * 0.36, 0.24, 0.1, 0.07, 'rgba(255,100,130,.38)');
  drawEyes(c, eyes); drawMouth(c, mouth);
  c.restore();
}

const sprites = new Map<string, HTMLCanvasElement>();
/** A ready-made picture of a face, `px` device pixels across, so drawing one in a match is a single copy. */
export function faceSprite(face: string, ring: string | undefined, px: number): HTMLCanvasElement {
  const size = Math.max(8, Math.ceil(px / 4) * 4), key = `${face}${ring ?? ''}/${size}`;
  let el = sprites.get(key);
  if (!el) {
    if (sprites.size > 200) sprites.clear();
    el = document.createElement('canvas'); el.width = el.height = size;
    const c = el.getContext('2d')!;
    c.translate(size / 2, size / 2); c.scale(size / 2, size / 2); drawFace(c, face, ring);
    sprites.set(key, el);
  }
  return el;
}
