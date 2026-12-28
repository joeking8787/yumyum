import { CHARACTERS, type CharacterId } from '../meta/characters';
import { faceParts } from '../meta/faces';

type Ctx = CanvasRenderingContext2D;

export const BACKDROPS = [['Mint', '#D3F3E6'], ['Butter', '#FFE7B8'], ['Pink', '#FFD9E4'], ['Lavender', '#E5DAFB'], ['Sky', '#CDE8FB'], ['Pearl', '#ECEAF0'], ['Peach', '#FFDCC7'], ['Lime', '#EEF4C0']] as const;
/** What a screen reader calls each option. */
export const OPTION_NAMES = {
  eyes: ['Dot eyes', 'Happy eyes', 'Wink', 'Sparkly eyes', 'Sleepy eyes', 'Heart eyes'],
  mouth: ['Smile', 'Giggle', 'Ooh', 'Kitty smile', 'Tongue out', 'Hmm'],
} as const;

const INK = '#5A3D42', NOSE = '#6B444A', NORI = '#41574D', LEAF = '#8FD19A', PINK = '#FFB3C4', WHITE = '#FFFDF8', GOLD = '#FFD257', RED = '#F0607E', EAR = '#B98056', LINE = 0.034, TAU = 7;

/** Shapes with the outline every part shares. Pass a width of 0 for no outline. */
class Pen {
  constructor(readonly c: Ctx) {}
  shape(path: () => void, fill?: string, width = LINE): void {
    const { c } = this;
    c.beginPath(); path();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (width) { c.lineWidth = width; c.strokeStyle = INK; c.stroke(); }
  }
  oval(x: number, y: number, rx: number, ry: number, fill: string, width = 0, turn = 0): void { this.shape(() => this.c.ellipse(x, y, rx, ry, turn, 0, TAU), fill, width); }
  line(path: () => void, width = LINE, colour = INK): void { const { c } = this; c.beginPath(); path(); c.lineWidth = width; c.strokeStyle = colour; c.stroke(); }
  /** Draws a left-hand part, then its mirror image. */
  both(part: () => void): void { for (const s of [1, -1]) { this.c.save(); this.c.scale(s, 1); part(); this.c.restore(); } }
  within(path: () => void, draw: () => void): void { const { c } = this; c.save(); c.beginPath(); path(); c.clip(); draw(); c.restore(); }
  shine(x: number, y: number, r = 0.04): void { this.oval(x, y, r, r * 0.6, 'rgba(255,255,255,.7)', 0, -0.5); }

  // ---- things more than one character wears --------------------------------
  bow(x: number, y: number, k: number, fill: string): void {
    const { c } = this;
    for (const s of [-1, 1]) this.shape(() => { c.moveTo(x, y); c.bezierCurveTo(x + s * 0.08 * k, y - 0.2 * k, x + s * 0.27 * k, y - 0.17 * k, x + s * 0.24 * k, y); c.bezierCurveTo(x + s * 0.27 * k, y + 0.16 * k, x + s * 0.08 * k, y + 0.15 * k, x, y); }, fill, 0.028);
    this.oval(x, y, 0.055 * k, 0.06 * k, fill, 0.026);
  }
  flower(x: number, y: number, k: number, petal: string, heart = GOLD): void {
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; this.oval(x + Math.cos(a) * 0.1 * k, y + Math.sin(a) * 0.1 * k, 0.08 * k, 0.08 * k, petal, 0.024); }
    this.oval(x, y, 0.065 * k, 0.065 * k, heart);
  }
  /** Two leaves growing from a point. */
  leaves(y: number, k: number, fill = LEAF): void { const { c } = this; this.both(() => this.shape(() => { c.moveTo(0, y); c.quadraticCurveTo(0.06 * k, y - 0.21 * k, 0.29 * k, y - 0.15 * k); c.quadraticCurveTo(0.22 * k, y + 0.05 * k, 0, y); }, fill, 0.028)); }
  butter(y: number): void {
    const { c } = this;
    this.shape(() => { c.moveTo(-0.34, y); c.quadraticCurveTo(-0.3, y - 0.12, 0, y - 0.1); c.quadraticCurveTo(0.34, y - 0.12, 0.36, y + 0.02); c.quadraticCurveTo(0.36, y + 0.28, 0.27, y + 0.26); c.quadraticCurveTo(0.2, y + 0.24, 0.19, y + 0.12); c.quadraticCurveTo(0.1, y + 0.06, 0.06, y + 0.18); c.quadraticCurveTo(0, y + 0.38, -0.07, y + 0.22); c.quadraticCurveTo(-0.12, y + 0.08, -0.2, y + 0.12); c.quadraticCurveTo(-0.33, y + 0.14, -0.34, y); }, '#FFDF80', 0.028);
    this.shape(() => { c.moveTo(-0.2, y - 0.12); c.lineTo(0.02, y - 0.22); c.lineTo(0.22, y - 0.12); c.lineTo(0.22, y - 0.02); c.lineTo(0, y + 0.06); c.lineTo(-0.2, y - 0.03); c.closePath(); }, '#FFF0A8', 0.028);
    this.line(() => { c.moveTo(-0.2, y - 0.12); c.lineTo(0, y - 0.04); c.lineTo(0.22, y - 0.12); c.moveTo(0, y - 0.04); c.lineTo(0, y + 0.06); }, 0.02);
  }
  /** Something thick and sweet running down from the top of a head. */
  drip(y: number, w: number, fill: string): void {
    const { c } = this;
    this.shape(() => { c.moveTo(-w, y + 0.12); c.bezierCurveTo(-w * 0.8, y - 0.06, -w * 0.4, y - 0.05, 0, y - 0.05); c.bezierCurveTo(w * 0.4, y - 0.05, w * 0.8, y - 0.06, w, y + 0.12); c.quadraticCurveTo(w * 0.98, y + 0.28, w * 0.8, y + 0.2); c.quadraticCurveTo(w * 0.6, y + 0.1, w * 0.42, y + 0.22); c.quadraticCurveTo(w * 0.26, y + 0.4, w * 0.1, y + 0.2); c.quadraticCurveTo(-w * 0.1, y + 0.08, -w * 0.3, y + 0.22); c.quadraticCurveTo(-w * 0.48, y + 0.32, -w * 0.62, y + 0.2); c.quadraticCurveTo(-w * 0.9, y + 0.3, -w, y + 0.12); }, fill, 0.028);
    this.shine(-w * 0.45, y + 0.05, 0.07);
  }
  scarf(fill: string, tail: string): void {
    const { c } = this;
    this.shape(() => { c.moveTo(-0.68, 0.36); c.quadraticCurveTo(0, 0.54, 0.68, 0.36); c.quadraticCurveTo(0.78, 0.46, 0.69, 0.55); c.quadraticCurveTo(0, 0.76, -0.69, 0.55); c.quadraticCurveTo(-0.78, 0.46, -0.68, 0.36); }, fill);
    this.shape(() => c.roundRect(0.16, 0.5, 0.22, 0.32, 0.03), tail);
  }
  catEar(coat: string): void {
    const { c } = this;
    this.shape(() => { c.moveTo(-0.64, 0.1); c.quadraticCurveTo(-0.7, -0.5, -0.6, -0.63); c.quadraticCurveTo(-0.54, -0.68, -0.16, -0.3); }, coat);
    this.shape(() => { c.moveTo(-0.55, -0.14); c.quadraticCurveTo(-0.58, -0.42, -0.53, -0.48); c.quadraticCurveTo(-0.46, -0.46, -0.31, -0.29); }, PINK, 0);
  }
  roundEar(x: number, y: number, fill: string, inner: string): void { this.oval(x, y, 0.2, 0.2, fill, LINE); this.oval(x, y + 0.02, 0.105, 0.105, inner); }
}

/** Where a character's features go. */
interface Plan { eyeX: number; eyeY: number; mouthY: number; cheekX: number; cheekY: number; pale?: boolean; paleMouth?: boolean; }

/** A squishy dome, wide at the bottom. `low` is how far down the widest point sits. */
const dome = (c: Ctx, w: number, top: number, bottom: number, low = 0.62) => (): void => {
  const m = top + (bottom - top) * low, up = m - (m - top) * 0.5;
  c.moveTo(0, top); c.bezierCurveTo(w * 0.66, top, w, up, w, m); c.bezierCurveTo(w, bottom - 0.02, w * 0.62, bottom, 0, bottom);
  c.bezierCurveTo(-w * 0.62, bottom, -w, bottom - 0.02, -w, m); c.bezierCurveTo(-w, up, -w * 0.66, top, 0, top);
};

/** Each draws its head and markings, and says where the face goes. Item 4 is often a new coat, so it is handled here. */
const HEADS: Record<CharacterId, (p: Pen, special: boolean) => Partial<Plan>> = {
  cat(p, night) {
    const coat = night ? '#6A6480' : '#FFF3E6';
    p.both(() => p.catEar(coat)); head(p, coat);
    p.both(() => p.line(() => { p.c.moveTo(-0.56, 0.24); p.c.lineTo(-0.84, 0.19); p.c.moveTo(-0.56, 0.32); p.c.lineTo(-0.84, 0.34); }, 0.024));
    p.oval(0, 0.235, 0.034, 0.024, '#F48CA5');
    return { mouthY: 0.31, cheekX: 0.42, pale: night, paleMouth: night };
  },
  bunny(p, cocoa) {
    const coat = cocoa ? '#C99A78' : '#FFD6DF';
    p.both(() => { p.oval(-0.25, -0.55, 0.135, 0.36, coat, LINE, -0.12); p.oval(-0.25, -0.53, 0.062, 0.25, cocoa ? '#F3D3BB' : '#FF9FB6', 0, -0.12); });
    head(p, coat); p.oval(0, 0.235, 0.034, 0.024, cocoa ? NOSE : '#EE7F9B');
    return { mouthY: 0.3 };
  },
  mochi(p, matcha) {
    head(p, matcha ? '#CFE3A6' : '#FDEAF3', () => { if (matcha) for (let i = 0; i < 16; i++) p.oval(Math.sin(i * 2.4) * 0.6, -0.2 + ((i * 0.618) % 1) * 0.3, 0.014, 0.014, '#9DBB6C'); }, dome(p.c, 0.76, -0.26, 0.6));
    return {};
  },
  bear(p, polar) {
    const coat = polar ? '#F7FAFF' : '#D8A672';
    p.both(() => p.roundEar(-0.47, -0.32, coat, polar ? '#CFE0F5' : '#F6D3AC')); head(p, coat);
    p.oval(0, 0.31, 0.2, 0.155, polar ? '#E1EBF8' : '#F8E2C6'); p.oval(0, 0.23, 0.062, 0.044, NOSE);
    return { mouthY: 0.32 };
  },
  toast(p) {
    const { c } = p, slice = (k: number) => (): void => {
      c.moveTo(-0.52 * k, 0.6 * k); c.lineTo(-0.52 * k, -0.08 * k); c.bezierCurveTo(-0.82 * k, -0.2 * k, -0.74 * k, -0.56 * k, -0.4 * k, -0.56 * k); c.lineTo(0.4 * k, -0.56 * k);
      c.bezierCurveTo(0.74 * k, -0.56 * k, 0.82 * k, -0.2 * k, 0.52 * k, -0.08 * k); c.lineTo(0.52 * k, 0.6 * k); c.quadraticCurveTo(0.52 * k, 0.66 * k, 0.44 * k, 0.66 * k);
      c.lineTo(-0.44 * k, 0.66 * k); c.quadraticCurveTo(-0.52 * k, 0.66 * k, -0.52 * k, 0.6 * k);
    };
    p.shape(slice(1), '#DDA05E'); p.shape(slice(0.86), '#FFEBC4', 0);
    for (let i = 0; i < 14; i++) p.oval(Math.sin(i * 2.4) * 0.4, -0.4 + ((i * 0.618) % 1) * 0.9, 0.013, 0.013, '#EFD09C');
    return { eyeX: 0.24, eyeY: 0.13, mouthY: 0.22, cheekX: 0.37, cheekY: 0.26 };
  },
  frog(p, berry) {
    const coat = berry ? '#FFB0BF' : '#AFD67C', body = dome(p.c, 0.72, -0.26, 0.62, 0.6);
    p.both(() => p.oval(-0.33, -0.24, 0.2, 0.2, coat, LINE)); p.shape(body, coat, 0.036); p.both(() => p.oval(-0.33, -0.21, 0.168, 0.15, coat));
    p.within(body, () => {
      p.oval(0, 0.66, 0.44, 0.24, berry ? '#FFE0E6' : '#D9EFB2');
      if (berry) for (const [x, y] of [[0.5, -0.02], [0.16, -0.1], [0.62, 0.2]]) p.both(() => p.oval(x, y, 0.02, 0.032, '#FFF3B0'));
    });
    p.shape(body, undefined, 0.02);
    p.both(() => p.oval(-0.33, -0.2, 0.166, 0.13, coat));
    return { eyeX: 0.33, eyeY: -0.23, mouthY: 0.12, cheekX: 0.47, cheekY: 0.16 };
  },
  puppy(p, husky) {
    const { c } = p, ear = husky ? '#6E7A90' : EAR;
    head(p, WHITE, () => {
      if (husky) { p.shape(() => { c.moveTo(-1, 0.3); c.lineTo(-1, -1); c.lineTo(1, -1); c.lineTo(1, 0.3); c.quadraticCurveTo(0.5, 0.1, 0.42, 0.02); c.quadraticCurveTo(0.2, -0.16, 0, 0.12); c.quadraticCurveTo(-0.2, -0.16, -0.42, 0.02); c.quadraticCurveTo(-0.5, 0.1, -1, 0.3); }, '#A9B5C8', 0); }
      else p.oval(0.36, 0.08, 0.28, 0.34, '#DDAA78', 0, 0.2);
    });
    p.both(() => floppy(p, ear)); p.oval(0, 0.23, 0.068, 0.048, NOSE);
    return { eyeX: 0.25, mouthY: 0.3, cheekX: 0.4 };
  },
  onigiri(p, cat) {
    const { c } = p, rice = (): void => {
      c.moveTo(0, -0.6); c.bezierCurveTo(0.2, -0.6, 0.28, -0.42, 0.42, -0.16); c.bezierCurveTo(0.6, 0.14, 0.76, 0.36, 0.66, 0.54); c.bezierCurveTo(0.58, 0.66, 0.3, 0.64, 0, 0.64);
      c.bezierCurveTo(-0.3, 0.64, -0.58, 0.66, -0.66, 0.54); c.bezierCurveTo(-0.76, 0.36, -0.6, 0.14, -0.42, -0.16); c.bezierCurveTo(-0.28, -0.42, -0.2, -0.6, 0, -0.6);
    };
    if (cat) p.both(() => {
      p.shape(() => { c.moveTo(-0.5, 0); c.quadraticCurveTo(-0.62, -0.44, -0.52, -0.52); c.quadraticCurveTo(-0.4, -0.56, -0.12, -0.44); }, '#fff');
      p.shape(() => { c.moveTo(-0.44, -0.14); c.quadraticCurveTo(-0.5, -0.38, -0.45, -0.41); c.quadraticCurveTo(-0.36, -0.41, -0.26, -0.36); }, PINK, 0);
    });
    p.shape(rice, '#fff', 0.036);
    p.within(rice, () => { for (let i = 0; i < 22; i++) { const x = Math.sin(i * 2.4) * 0.55, y = -0.45 + ((i * 0.618) % 1); p.line(() => { c.moveTo(x, y); c.lineTo(x + 0.03, y + (i % 2 ? 0.015 : -0.015)); }, 0.018, '#E4DCE0'); } });
    p.shape(rice, undefined, 0.036); p.shape(() => c.roundRect(-0.22, 0.35, 0.44, 0.31, 0.04), NORI);
    return { eyeX: 0.23, eyeY: 0.05, mouthY: 0.14, cheekX: 0.37, cheekY: 0.17 };
  },
  pig(p, truffle) {
    const { c } = p, coat = '#FFBFCA';
    p.both(() => p.shape(() => { c.moveTo(-0.2, -0.33); c.quadraticCurveTo(-0.5, -0.68, -0.7, -0.5); c.quadraticCurveTo(-0.76, -0.28, -0.6, -0.06); c.quadraticCurveTo(-0.5, -0.2, -0.42, -0.24); }, coat));
    head(p, coat, () => { if (truffle) { p.oval(0.4, -0.04, 0.27, 0.28, '#8D7480', 0, 0.3); p.oval(-0.52, 0.5, 0.24, 0.16, '#8D7480', 0, 0.4); p.oval(-0.14, -0.33, 0.15, 0.1, '#8D7480'); } });
    p.both(() => p.shape(() => { c.moveTo(-0.68, -0.51); c.quadraticCurveTo(-0.46, -0.6, -0.3, -0.42); c.quadraticCurveTo(-0.36, -0.2, -0.5, -0.12); c.quadraticCurveTo(-0.66, -0.28, -0.68, -0.51); }, truffle ? '#8D7480' : '#FF9DB0', 0.03));
    p.oval(0, 0.25, 0.17, 0.115, '#FF9DB0', 0.03); p.both(() => p.oval(-0.06, 0.25, 0.026, 0.04, '#C25F76'));
    return { eyeX: 0.31, mouthY: 0.41 };
  },
  pancake(p, bear) {
    if (bear) p.both(() => p.roundEar(-0.47, -0.37, '#E0A35C', '#FBE0A8'));
    for (const [y, k] of [[0.5, 1], [0.22, 0.97], [-0.1, 0.92]]) {
      const layer = (): void => p.c.roundRect(-0.7 * k, y - 0.17, 1.4 * k, 0.34, 0.17);
      p.shape(layer, '#FBE0A8', 0); p.within(layer, () => p.shape(() => p.c.rect(-1, y - 0.2, 2, 0.13), '#E0A35C', 0)); p.shape(layer);
    }
    p.oval(0, -0.24, 0.61, 0.15, '#EDB66F', LINE);
    return { eyeX: 0.26, eyeY: 0.21, mouthY: 0.27, cheekX: 0.45, cheekY: 0.29 };
  },
  penguin(p, chick) {
    const { c } = p;
    head(p, chick ? '#C3C9D6' : '#8DB9E8', () => { p.both(() => p.oval(-0.24, 0.2, 0.33, 0.36, WHITE)); p.oval(0, 0.46, 0.52, 0.32, WHITE); }, dome(c, 0.7, -0.52, 0.64, 0.6));
    if (chick) for (const s of [-1, 0, 1]) p.line(() => { c.moveTo(s * 0.03, -0.52); c.quadraticCurveTo(s * 0.06, -0.62, s * 0.13, -0.66); }, 0.032);
    p.shape(() => { c.moveTo(-0.11, 0.22); c.quadraticCurveTo(0, 0.12, 0.11, 0.22); c.quadraticCurveTo(0, 0.36, -0.11, 0.22); }, '#FFB347', 0.026);
    return { eyeX: 0.26, mouthY: 0.36, cheekX: 0.41 };
  },
  panda(p, rosy) {
    const dark = rosy ? '#E58AA5' : '#6A6172';
    p.both(() => p.oval(-0.46, -0.34, 0.19, 0.19, rosy ? dark : '#5C5463', LINE)); head(p, '#FFFEFB', () => p.both(() => p.oval(-0.27, 0.15, 0.155, 0.19, dark, 0, 0.45)));
    p.oval(0, 0.25, 0.06, 0.042, NOSE);
    return { eyeX: 0.255, mouthY: 0.32, cheekX: 0.47, cheekY: 0.36, pale: true };
  },
};

function head(p: Pen, fill: string, marks?: () => void, path = dome(p.c, 0.68, -0.36, 0.64)): void {
  p.shape(path, fill, 0);
  p.within(path, () => { marks?.(); p.oval(-0.3, -0.17, 0.17, 0.07, 'rgba(255,255,255,.5)', 0, -0.5); });
  p.shape(path, undefined, 0.036);
}
function floppy(p: Pen, fill: string): void {
  const { c } = p;
  p.shape(() => { c.moveTo(-0.3, -0.34); c.bezierCurveTo(-0.55, -0.5, -0.86, -0.3, -0.85, 0.08); c.bezierCurveTo(-0.84, 0.3, -0.62, 0.3, -0.58, 0.06); c.quadraticCurveTo(-0.55, -0.12, -0.36, -0.27); }, fill);
}

/** The first three items of each character, and the fourth where it goes on top rather than being a coat. */
const ITEMS: Record<CharacterId, ((p: Pen) => void)[]> = {
  cat: [
    (p) => p.bow(0.36, -0.36, 1, '#B7AAF5'),
    (p) => { const x = -0.36, y = -0.28; p.shape(() => { p.c.moveTo(x + 0.1, y); p.c.lineTo(x + 0.22, y - 0.09); p.c.lineTo(x + 0.22, y + 0.09); p.c.closePath(); }, '#7FC4EE', 0.026); p.oval(x, y, 0.15, 0.095, '#9FD8F7', 0.028); p.oval(x - 0.07, y - 0.015, 0.018, 0.018, INK); },
    (p) => { const band = (): void => { p.c.moveTo(-0.54, 0.53); p.c.quadraticCurveTo(0, 0.76, 0.54, 0.53); }; p.line(band, 0.12); p.line(band, 0.065, '#F47C93'); p.oval(0, 0.7, 0.09, 0.09, GOLD, 0.028); p.line(() => { p.c.moveTo(0, 0.71); p.c.lineTo(0, 0.77); }, 0.024); },
  ],
  bunny: [
    (p) => { const { c } = p; c.save(); c.translate(0.4, -0.25); c.rotate(0.5); p.leaves(-0.13, 0.6); p.shape(() => { c.moveTo(-0.1, -0.12); c.quadraticCurveTo(0, -0.2, 0.1, -0.12); c.quadraticCurveTo(0.09, 0.06, 0, 0.22); c.quadraticCurveTo(-0.09, 0.06, -0.1, -0.12); }, '#FFA25E', 0.028); p.line(() => { c.moveTo(-0.07, -0.02); c.lineTo(0, -0.02); c.moveTo(0.06, 0.05); c.lineTo(0.01, 0.05); }, 0.02); c.restore(); },
    (p) => p.flower(0.4, -0.26, 1.35, '#FFF3F6', '#FF8FAE'),
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.5, -0.22); c.bezierCurveTo(-0.7, -0.44, -0.26, -0.58, 0.08, -0.54); c.bezierCurveTo(0.56, -0.5, 0.66, -0.34, 0.5, -0.22); c.quadraticCurveTo(0, -0.36, -0.5, -0.22); }, '#8FA8E8'); p.line(() => { c.moveTo(0.04, -0.54); c.lineTo(0.07, -0.63); }, 0.05); p.shine(-0.24, -0.43, 0.08); },
  ],
  mochi: [
    (p) => { const { c } = p; p.shape(() => { c.moveTo(0, -0.12); c.bezierCurveTo(-0.2, -0.22, -0.3, -0.5, -0.12, -0.55); c.quadraticCurveTo(0, -0.58, 0.12, -0.55); c.bezierCurveTo(0.3, -0.5, 0.2, -0.22, 0, -0.12); }, '#FF7F8E'); for (const [x, y] of [[-0.1, -0.4], [0.08, -0.42], [-0.01, -0.28]]) p.oval(x, y, 0.014, 0.024, '#FFF0A5'); p.leaves(-0.53, 0.8); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.75, 0.3); c.quadraticCurveTo(-0.3, 0.4, 0, 0.62); c.quadraticCurveTo(0.3, 0.4, 0.75, 0.3); c.bezierCurveTo(0.78, 0.6, 0.4, 0.72, 0, 0.7); c.bezierCurveTo(-0.4, 0.72, -0.78, 0.6, -0.75, 0.3); }, '#7DB989'); p.both(() => p.line(() => { c.moveTo(-0.64, 0.42); c.quadraticCurveTo(-0.34, 0.5, -0.12, 0.64); }, 0.02, '#5B9A6B')); },
    (p) => { p.oval(0, -0.36, 0.21, 0.17, '#FFA94D', LINE); p.shine(-0.08, -0.42, 0.05); p.leaves(-0.52, 0.65); },
  ],
  bear: [
    (p) => p.drip(-0.36, 0.42, '#FFC247'),
    (p) => p.bow(0, 0.66, 1.15, '#8CC6F2'),
    (p) => { const { c } = p, x = 0.1, y = -0.52; for (const s of [-1, 1]) p.oval(x + s * 0.07, y - 0.13, 0.075, 0.1, '#E4F4FF', 0.024, s * 0.5); p.oval(x, y, 0.17, 0.115, '#FFD65C', 0.03); p.line(() => { c.moveTo(x - 0.01, y - 0.1); c.lineTo(x - 0.01, y + 0.1); c.moveTo(x + 0.08, y - 0.08); c.lineTo(x + 0.08, y + 0.08); }, 0.04); p.oval(x - 0.09, y - 0.015, 0.018, 0.022, INK); },
  ],
  toast: [
    (p) => p.butter(-0.5),
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.56, -0.24); c.bezierCurveTo(-0.6, -0.5, -0.3, -0.49, 0, -0.49); c.bezierCurveTo(0.3, -0.49, 0.6, -0.5, 0.56, -0.24); c.quadraticCurveTo(0.48, -0.06, 0.38, -0.16); c.quadraticCurveTo(0.3, -0.24, 0.2, -0.08); c.quadraticCurveTo(0.1, 0.02, 0.02, -0.14); c.quadraticCurveTo(-0.08, -0.22, -0.18, -0.12); c.quadraticCurveTo(-0.3, 0, -0.38, -0.16); c.quadraticCurveTo(-0.5, -0.08, -0.56, -0.24); }, RED, 0.026); p.oval(-0.3, -0.35, 0.11, 0.035, 'rgba(255,255,255,.55)', 0, -0.15); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.42, -0.5); c.bezierCurveTo(-0.36, -0.78, -0.1, -0.62, 0.06, -0.7); c.bezierCurveTo(0.3, -0.8, 0.5, -0.62, 0.42, -0.48); c.bezierCurveTo(0.48, -0.3, 0.22, -0.34, 0.12, -0.28); c.bezierCurveTo(-0.06, -0.2, -0.14, -0.34, -0.24, -0.32); c.bezierCurveTo(-0.4, -0.28, -0.5, -0.38, -0.42, -0.5); }, WHITE, 0.03); p.oval(0.02, -0.5, 0.15, 0.13, '#FFC24A', 0.026); p.shine(-0.03, -0.55); },
    (p) => p.both(() => p.shape(() => { const { c } = p; c.moveTo(-0.42, -0.52); c.bezierCurveTo(-0.7, -0.66, -0.92, -0.36, -0.88, -0.04); c.bezierCurveTo(-0.85, 0.16, -0.64, 0.16, -0.62, -0.04); c.quadraticCurveTo(-0.6, -0.22, -0.44, -0.36); }, EAR)),
  ],
  frog: [
    (p) => { const stem = (): void => { p.c.moveTo(0, -0.25); p.c.quadraticCurveTo(0.02, -0.38, 0, -0.46); }; p.line(stem, 0.07); p.line(stem, LINE, '#79BE84'); p.leaves(-0.45, 1); },
    (p) => { const { c } = p; p.shape(() => { c.ellipse(0, -0.38, 0.4, 0.12, 0, -1.2, 4.75); c.lineTo(0, -0.38); c.closePath(); }, '#7CC08A', 0.03); p.flower(-0.14, -0.5, 0.9, '#FFC2D6'); },
    (p) => { const { c } = p; c.save(); c.translate(0, -0.09); p.shape(() => { c.moveTo(-0.36, -0.4); c.bezierCurveTo(-0.34, -0.86, 0.34, -0.86, 0.36, -0.4); }, '#FFD65C'); p.shape(() => { c.moveTo(-0.58, -0.34); c.quadraticCurveTo(0, -0.56, 0.58, -0.34); c.quadraticCurveTo(0.5, -0.27, 0.36, -0.31); c.quadraticCurveTo(0, -0.42, -0.36, -0.31); c.quadraticCurveTo(-0.5, -0.27, -0.58, -0.34); }, '#FFC53A'); c.restore(); },
  ],
  puppy: [
    (p) => { const { c } = p; c.save(); c.translate(0.05, -0.36); c.rotate(-0.25); p.shape(() => { c.moveTo(-0.15, -0.045); c.bezierCurveTo(-0.2, -0.16, -0.32, -0.08, -0.25, 0); c.bezierCurveTo(-0.32, 0.08, -0.2, 0.16, -0.15, 0.045); c.lineTo(0.15, 0.045); c.bezierCurveTo(0.2, 0.16, 0.32, 0.08, 0.25, 0); c.bezierCurveTo(0.32, -0.08, 0.2, -0.16, 0.15, -0.045); c.closePath(); }, '#fff', 0.03); c.restore(); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.6, 0.44); c.quadraticCurveTo(0, 0.62, 0.6, 0.44); c.quadraticCurveTo(0.56, 0.62, 0.32, 0.66); c.lineTo(0, 0.86); c.lineTo(-0.32, 0.66); c.quadraticCurveTo(-0.56, 0.62, -0.6, 0.44); }, '#F47C7C'); for (const [x, y] of [[-0.3, 0.58], [0, 0.63], [0.3, 0.58], [0, 0.76]]) p.oval(x, y, 0.026, 0.026, '#fff'); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.38, -0.24); c.bezierCurveTo(-0.4, -0.62, 0.4, -0.62, 0.38, -0.24); c.quadraticCurveTo(0, -0.34, -0.38, -0.24); }, '#7FC4EE'); p.line(() => { c.moveTo(0, -0.52); c.lineTo(0, -0.3); }, 0.022); p.shape(() => { c.moveTo(-0.3, -0.25); c.quadraticCurveTo(0, -0.36, 0.3, -0.25); c.quadraticCurveTo(0.42, -0.12, 0.24, -0.12); c.quadraticCurveTo(0, -0.2, -0.24, -0.12); c.quadraticCurveTo(-0.42, -0.12, -0.3, -0.25); }, '#5EA9DC'); p.oval(0, -0.53, 0.035, 0.028, '#5EA9DC', 0.024); },
  ],
  onigiri: [
    (p) => { p.oval(0, -0.56, 0.14, 0.125, '#E95C72', 0.03); p.shine(-0.04, -0.6); p.leaves(-0.67, 0.7, '#84C68F'); },
    (p) => p.scarf(NORI, '#4D665A'),
    (p) => { const { c } = p; p.shape(() => { c.moveTo(0.33, -0.62); c.quadraticCurveTo(0.5, -0.8, 0.58, -0.68); c.quadraticCurveTo(0.5, -0.55, 0.36, -0.52); }, '#F47C5E', 0.026); p.shape(() => { c.moveTo(-0.4, -0.38); c.bezierCurveTo(-0.36, -0.72, 0.1, -0.8, 0.38, -0.62); c.quadraticCurveTo(0.44, -0.52, 0.34, -0.48); c.bezierCurveTo(0.1, -0.54, -0.1, -0.5, -0.2, -0.32); c.quadraticCurveTo(-0.36, -0.24, -0.4, -0.38); }, '#FFB08E', 0.03); for (const [a, b, x, y] of [[-0.2, -0.63, -0.12, -0.47], [0.02, -0.71, 0.04, -0.53], [0.22, -0.69, 0.2, -0.53]]) p.line(() => { c.moveTo(a, b); c.lineTo(x, y); }, LINE, '#F2805F'); },
  ],
  pig: [
    (p) => p.flower(-0.2, -0.33, 1.25, '#fff'),
    (p) => { const { c } = p, cone = (): void => { c.moveTo(-0.24, -0.29); c.lineTo(0, -0.8); c.lineTo(0.24, -0.29); c.quadraticCurveTo(0, -0.39, -0.24, -0.29); }; p.shape(cone, '#A9DDF7'); p.within(cone, () => { for (const y of [-0.38, -0.58]) p.line(() => { c.moveTo(-0.3, y); c.lineTo(0.3, y - 0.12); }, 0.06, '#FFE28A'); }); p.shape(cone); p.oval(0, -0.8, 0.07, 0.07, '#FF8FAE', 0.026); },
    (p) => { const { c } = p; p.line(() => { c.moveTo(0.01, -0.7); c.quadraticCurveTo(0.03, -0.82, 0.12, -0.85); }, 0.03); p.shape(() => { c.moveTo(-0.32, -0.3); c.bezierCurveTo(-0.44, -0.46, -0.24, -0.5, -0.2, -0.48); c.bezierCurveTo(-0.24, -0.62, -0.06, -0.62, 0, -0.64); c.bezierCurveTo(0.08, -0.62, 0.24, -0.62, 0.2, -0.48); c.bezierCurveTo(0.26, -0.5, 0.44, -0.46, 0.32, -0.3); c.quadraticCurveTo(0, -0.22, -0.32, -0.3); }, WHITE); p.line(() => { c.moveTo(-0.16, -0.46); c.quadraticCurveTo(0, -0.4, 0.14, -0.47); }, 0.022, '#D9C9CF'); p.oval(0, -0.67, 0.095, 0.09, RED, 0.028); p.shine(-0.03, -0.7, 0.03); },
  ],
  pancake: [
    (p) => p.butter(-0.3),
    (p) => { for (const [x, y] of [[-0.17, -0.3], [0.17, -0.31], [0, -0.26], [0.01, -0.44]]) { p.oval(x, y, 0.115, 0.105, '#7D8FE0', 0.028); p.shine(x - 0.03, y - 0.04, 0.03); p.oval(x + 0.02, y - 0.01, 0.026, 0.02, '#5667B8'); } p.c.save(); p.c.translate(0.2, 0); p.leaves(-0.4, 0.5); p.c.restore(); },
    (p) => p.drip(-0.3, 0.55, '#8A5A4A'),
  ],
  penguin: [
    (p) => { p.scarf('#F47C7C', '#F9A09A'); for (const y of [0.6, 0.7]) p.line(() => { p.c.moveTo(0.19, y); p.c.lineTo(0.35, y); }, 0.028, '#fff'); },
    (p) => { const band = (): void => p.c.ellipse(0, 0.02, 0.71, 0.62, 0, Math.PI * 1.02, Math.PI * 1.98); p.line(band, 0.1); p.line(band, 0.05, '#FFB3C9'); p.both(() => { for (let i = 0; i < 6; i++) p.oval(-0.7 + Math.cos(i) * 0.05, 0.08 + Math.sin(i) * 0.08, 0.1, 0.1, '#FFC9D8', 0.03); p.oval(-0.7, 0.08, 0.13, 0.155, '#FFC9D8'); }); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.23, -0.44); c.lineTo(-0.25, -0.6); c.bezierCurveTo(-0.46, -0.62, -0.38, -0.86, -0.2, -0.79); c.bezierCurveTo(-0.14, -0.94, 0.14, -0.94, 0.2, -0.79); c.bezierCurveTo(0.38, -0.86, 0.46, -0.62, 0.25, -0.6); c.lineTo(0.23, -0.44); c.quadraticCurveTo(0, -0.52, -0.23, -0.44); }, WHITE); p.line(() => { c.moveTo(-0.24, -0.54); c.quadraticCurveTo(0, -0.61, 0.24, -0.54); }, 0.022); },
  ],
  panda: [
    (p) => { const { c } = p; c.save(); c.translate(0, -0.42); c.rotate(-0.35); for (const x of [-0.18, 0, 0.18]) p.shape(() => c.roundRect(x - 0.095, -0.055, 0.19, 0.11, 0.03), '#9CCB74', 0.026); c.translate(0.18, -0.03); p.leaves(-0.02, 0.8, '#7DB96A'); c.restore(); },
    (p) => { const { c } = p; for (const x of [-0.16, 0, 0.16]) p.line(() => { c.moveTo(x - 0.08, -0.56); c.quadraticCurveTo(x, -0.7, x + 0.08, -0.56); }, 0.05, '#F4CE7A'); p.line(() => { c.moveTo(0.06, -0.55); c.lineTo(0.3, -0.84); c.moveTo(0.15, -0.55); c.lineTo(0.38, -0.8); }, 0.034, '#B5775A'); p.shape(() => { c.moveTo(-0.36, -0.56); c.lineTo(0.36, -0.56); c.bezierCurveTo(0.34, -0.36, 0.2, -0.29, 0, -0.29); c.bezierCurveTo(-0.2, -0.29, -0.34, -0.36, -0.36, -0.56); }, '#F47C7C'); p.line(() => { c.moveTo(-0.3, -0.47); c.lineTo(0.3, -0.47); }, 0.03, '#fff'); },
    (p) => { const { c } = p; p.shape(() => { c.moveTo(-0.46, -0.16); c.bezierCurveTo(-0.46, -0.56, 0, -0.76, 0.44, -0.62); c.quadraticCurveTo(0.68, -0.5, 0.66, -0.24); c.quadraticCurveTo(0.54, -0.42, 0.4, -0.38); c.quadraticCurveTo(0.46, -0.28, 0.46, -0.16); c.quadraticCurveTo(0, -0.32, -0.46, -0.16); }, '#A9B8F0'); for (const [x, y] of [[-0.2, -0.42], [0.08, -0.52], [0.18, -0.36]]) p.oval(x, y, 0.028, 0.028, '#FFF3B0'); p.shape(() => { c.moveTo(-0.48, -0.2); c.quadraticCurveTo(0, -0.38, 0.48, -0.2); c.quadraticCurveTo(0.54, -0.12, 0.46, -0.08); c.quadraticCurveTo(0, -0.26, -0.46, -0.08); c.quadraticCurveTo(-0.54, -0.12, -0.48, -0.2); }, WHITE); p.oval(0.66, -0.2, 0.085, 0.085, WHITE, 0.028); },
  ],
};

function drawEyes(p: Pen, kind: number, { eyeX, eyeY: y, pale }: Plan, big: boolean): void {
  const { c } = p, ink = pale ? '#fff' : INK;
  for (const s of [-1, 1]) {
    const x = s * eyeX, dot = (r: number): void => {
      p.oval(x, y, r, r * 1.12, pale ? '#33293A' : INK); p.oval(x - r * 0.3, y - r * 0.38, r * (pale ? 0.5 : 0.38), r * (pale ? 0.5 : 0.38), '#fff');
      if (pale) p.line(() => c.ellipse(x, y, r, r * 1.12, 0, 0, TAU), 0.016, 'rgba(255,255,255,.8)');
    };
    if (kind === 1) p.line(() => c.arc(x, y + 0.03, 0.066, Math.PI * 1.1, -0.1 * Math.PI), 0.036, ink);
    else if (kind === 2 && s > 0) p.line(() => { c.moveTo(x + 0.05, y - 0.05); c.lineTo(x - 0.05, y); c.lineTo(x + 0.05, y + 0.05); }, 0.036, ink);
    else if (kind === 3) { dot(0.092); p.oval(x + 0.026, y + 0.038, 0.02, 0.02, '#fff'); }
    else if (kind === 4) p.line(() => c.arc(x, y - 0.03, 0.066, 0.1 * Math.PI, 0.9 * Math.PI), 0.036, ink);
    else if (kind === 5) p.shape(() => { c.moveTo(x, y + 0.085); c.bezierCurveTo(x - 0.14, y - 0.02, x - 0.06, y - 0.11, x, y - 0.035); c.bezierCurveTo(x + 0.06, y - 0.11, x + 0.14, y - 0.02, x, y + 0.085); }, pale ? '#FF9DBB' : '#F2668A', 0);
    else dot(big ? 0.062 : 0.054);
  }
}

function drawMouth(p: Pen, kind: number, { mouthY: y, paleMouth }: Plan, who: CharacterId): void {
  const { c } = p, ink = paleMouth ? '#fff' : INK;
  // A frog's own smile is wide, and a penguin's is its beak.
  if (kind === 0 && who === 'frog') p.line(() => { c.moveTo(-0.2, y - 0.02); c.quadraticCurveTo(0, y + 0.13, 0.2, y - 0.02); });
  else if (kind === 0 && who === 'penguin') return;
  else if (kind === 0) p.line(() => c.arc(0, y - 0.02, 0.055, 0.15 * Math.PI, 0.85 * Math.PI), 0.032, ink);
  else if (kind === 1) p.shape(() => { c.moveTo(-0.08, y - 0.01); c.quadraticCurveTo(0, y + 0.015, 0.08, y - 0.01); c.bezierCurveTo(0.075, y + 0.14, -0.075, y + 0.14, -0.08, y - 0.01); }, '#E0607F', 0.028);
  else if (kind === 2) p.oval(0, y + 0.03, 0.034, 0.042, ink);
  else if (kind === 3) p.line(() => { c.arc(-0.044, y, 0.044, 0, Math.PI); c.moveTo(0.088, y); c.arc(0.044, y, 0.044, 0, Math.PI); }, 0.03, ink);
  else if (kind === 4) { p.line(() => { c.moveTo(-0.075, y); c.quadraticCurveTo(0, y + 0.05, 0.075, y); }, 0.03, ink); p.shape(() => c.roundRect(-0.015, y + 0.022, 0.075, 0.085, 0.036), '#FF8FA8', 0.02); }
  else p.line(() => { c.moveTo(-0.05, y + 0.02); c.lineTo(0.05, y + 0.02); }, 0.032, ink);
}

/** Draws a face code inside a circle of radius 1. `ring` is the turf colour it belongs to. */
export function drawFace(c: Ctx, face: string, ring?: string): void {
  const [character, eyes, mouth, item, background] = faceParts(face), { id } = CHARACTERS[character], p = new Pen(c);
  c.save(); c.lineJoin = c.lineCap = 'round';
  p.oval(0, 0, 1, 1, ring ?? '#fff');
  if (ring) p.oval(0, 0, 0.87, 0.87, '#fff');
  c.beginPath(); c.arc(0, 0, ring ? 0.84 : 0.95, 0, TAU); c.fillStyle = BACKDROPS[background][1]; c.fill(); c.clip();
  // Room for tall ears and hats.
  if (id === 'bunny') { c.translate(0, 0.1); c.scale(0.94, 0.94); } else c.translate(0, 0.04);
  const plan: Plan = { eyeX: 0.27, eyeY: 0.17, mouthY: 0.27, cheekX: 0.43, cheekY: 0.3, ...HEADS[id](p, item === 4) };
  p.both(() => p.oval(-plan.cheekX, plan.cheekY, 0.095, 0.058, 'rgba(255,110,145,.42)'));
  drawEyes(p, eyes, plan, id === 'frog'); drawMouth(p, mouth, plan, id);
  if (item) ITEMS[id][item - 1]?.(p);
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
