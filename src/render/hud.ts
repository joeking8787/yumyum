import { CONFIG } from '../game/config';
import type { Engine } from '../game/engine';
import { POWERUPS } from '../game/powerups';
import type { Entity, PowerupId, Vec2 } from '../game/types';
import type { Stick } from '../input/dualPointer';
import { drawCrown } from './creatures';
import { faceSprite } from './faces';
import { drawPowerup } from './renderer';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export const keyCount = (n: number): string => `${n} ${n === 1 ? 'key' : 'keys'}`;
/** Toasts appear one at a time so a big match end stays readable. */
export class Toasts {
  private queue: string[] = [];
  private busy = false;
  add(...lines: string[]): void { this.queue.push(...lines); if (!this.busy) this.next(); }
  private next(): void {
    const t = this.queue.shift();
    this.busy = t !== undefined;
    if (t === undefined) return;
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = t;
    $('toasts').append(el);
    setTimeout(() => { el.remove(); this.next(); }, 1900);
  }
}

export interface HudInfo { duo: boolean; flip: boolean; me: number; race?: string; tip?: string; /** Battle: called as the Use button goes down. */ onUse?: () => void; }

/** Everything drawn over a running match. Text refreshes five times a second, sticks every frame. */
export class Hud {
  private readonly root = $('hud');
  private readonly map = document.createElement('canvas');
  private image: ImageData | null = null;
  private timer = 0;
  private info: HudInfo = { duo: false, flip: false, me: 1 };
  private rgb: number[][] = [];
  private held: PowerupId | null = null;

  show(info: HudInfo, eng: Engine): void {
    this.info = info; this.timer = 0;
    this.root.hidden = false;
    this.root.className = `hud${info.duo ? ' duo' : ''}${info.flip ? ' flip' : ''}${info.onUse ? ' battle' : ''}`;
    this.root.innerHTML = `<div class="score"><b id="h-pct"></b><span id="h-sub"></span><span id="h-keys"></span></div>
      ${info.duo ? '<div class="p2score"><b id="h-pct2"></b><span id="h-sub2"></span></div>' : ''}
      <div class="clock" id="h-clock"></div><div class="race" id="h-race" hidden></div><ol class="board" id="h-board">${'<li><canvas width="66" height="78" aria-hidden="true"></canvas><span></span><b></b></li>'.repeat(Math.min(5, eng.state.entities.length))}</ol>
      <canvas id="mini" width="224" height="224"></canvas>
      <button class="btn" id="pause" data-act="pause" aria-label="Pause"><i></i></button>
      <div id="h-sticks"></div>${info.tip ? `<div class="tip" id="h-tip">${esc(info.tip)}</div>` : ''}
      ${info.onUse ? '<button id="use" tabindex="-1" aria-label="Use. Nothing to use yet"><canvas width="176" height="176" aria-hidden="true"></canvas></button><div id="h-banner" role="status"></div>' : ''}`;
    this.held = null;
    // Fires as the finger lands. The button sits over the canvas, so the joystick never sees the touch.
    if (info.onUse) $('use').addEventListener('pointerdown', (e) => { e.preventDefault(); info.onUse!(); });
    this.map.width = this.map.height = eng.grid.n;
    this.image = this.map.getContext('2d')!.createImageData(eng.grid.n, eng.grid.n);
    this.rgb = eng.state.entities.map((e) => { const v = parseInt(e.color.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; });
  }
  /** The Use button's icon, or an empty outline. */
  private slot(held: PowerupId | null): void {
    if (held === this.held) return;
    this.held = held;
    const b = $('use'), g = b.querySelector('canvas')!.getContext('2d')!;
    b.className = held ? 'full' : ''; b.setAttribute('aria-label', held ? `Use ${POWERUPS[held]}` : 'Use. Nothing to use yet');
    g.clearRect(0, 0, 176, 176);
    if (held) { g.save(); g.translate(88, 88); drawPowerup(g, held, 54); g.restore(); }
  }
  /** Squashes the button, for a press from the keyboard too. */
  used(): void { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.getElementById('use')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14, .78)' }, { transform: 'scale(1)' }], 220); }
  /** Big words across the match, for a moment. */
  banner(text: string, late: boolean): void {
    const el = document.getElementById('h-banner');
    if (el) el.innerHTML = `<b class="banner${late ? ' late' : ''}">${esc(text)}</b>`;
  }

  hide(): void { this.root.hidden = true; }
  dropTip(): void { document.getElementById('h-tip')?.remove(); }

  update(eng: Engine, dt: number, sticks: (Stick | null)[], race?: string, keys?: { spot: Vec2 | null; won: number } | null): void {
    $('h-sticks').innerHTML = sticks.map((s) => (s ? `<div class="stick" style="left:${s.ox}px;top:${s.oy}px"><i style="transform:translate(${s.x - s.ox}px,${s.y - s.oy}px)"></i></div>` : '')).join('');
    if (this.info.onUse) this.slot(eng.entity(this.info.me).held);
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.2;
    const s = eng.state, mine = this.info.duo ? [1, 2] : [this.info.me];
    mine.forEach((id, i) => {
      const e = eng.entity(id), n = i ? '2' : '';
      $(`h-pct${n}`).textContent = e.alive ? `${eng.pct(id).toFixed(1)}%` : eng.suddenDeath ? 'Out' : 'Resting';
      $(`h-sub${n}`).textContent = `${this.info.duo ? `${e.name} · ` : ''}${eng.score(e)} points · ${e.kills} ${e.kills === 1 ? 'boop' : 'boops'}`;
    });
    $('h-keys').textContent = keys?.won ? keyCount(keys.won) : '';
    const left = Math.max(0, Math.ceil(eng.limit - s.elapsedSec)), clock = $('h-clock');
    clock.textContent = eng.limit ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
    clock.className = left <= 10 || eng.suddenDeath ? 'clock low' : eng.finalLap ? 'clock gold' : 'clock';
    const raceEl = $('h-race'); raceEl.hidden = !race; if (race) raceEl.textContent = race;
    if (!this.info.duo) {
      const rank = eng.ranking(), rows = rank.slice(0, 5), me = eng.entity(this.info.me);
      if (!rows.includes(me)) rows[4] = me;
      rows.forEach((e, i) => this.row(i, e, rank.indexOf(e) + 1, eng));
    }
    this.minimap(eng, keys?.spot);
  }

  private row(i: number, e: Entity, place: number, eng: Engine): void {
    const li = $('h-board').children[i] as HTMLElement | undefined;
    if (!li) return;
    const [pic, name, pct] = li.children as unknown as [HTMLCanvasElement, HTMLElement, HTMLElement], crown = eng.state.crownId === e.id;
    li.className = e.id === this.info.me ? 'me' : '';
    name.textContent = `${place}. ${e.name}`; pct.textContent = eng.pct(e.id).toFixed(1);
    const key = `${e.face}${e.color}${crown ? '+' : ''}`;
    if (li.dataset.key === key) return;
    li.dataset.key = key;
    const g = pic.getContext('2d')!;
    g.clearRect(0, 0, 66, 78); g.drawImage(faceSprite(e.face, e.color, 66), 0, 12, 66, 66);
    if (crown) { g.save(); g.translate(33, 23); g.scale(21, 21); drawCrown(g); g.restore(); }
  }

  private minimap(eng: Engine, key?: Vec2 | null): void {
    const img = this.image, { cells, extent } = eng.grid;
    if (!img) return;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i], o = i * 4, v = this.rgb[c - 1];
      img.data[o] = v ? v[0] * 0.93 : c ? 205 : 250; img.data[o + 1] = v ? v[1] * 0.93 : c ? 225 : 246; img.data[o + 2] = v ? v[2] * 0.93 : c ? 218 : 238; img.data[o + 3] = 255;
    }
    this.map.getContext('2d')!.putImageData(img, 0, 0);
    const g = $<HTMLCanvasElement>('mini').getContext('2d')!, S = CONFIG.MINIMAP_SIZE_PX * 2;
    g.drawImage(this.map, 0, 0, S, S);
    const at = (p: Vec2): [number, number] => [(p.x / extent + 1) * S / 2, (p.y / extent + 1) * S / 2];
    if (key) {
      // A diamond, so it can't be taken for the crown wearer's dot.
      const [x, y] = at(key);
      g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 11, y); g.lineTo(x, y + 13); g.lineTo(x - 11, y); g.closePath();
      g.lineJoin = 'round'; g.strokeStyle = '#8A5F1C'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#FFD257'; g.fill();
    }
    for (const p of eng.power?.parcels ?? []) { const [x, y] = at(p); g.fillStyle = '#C2417A'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.rect(x - 7, y - 7, 14, 14); g.stroke(); g.fill(); }
    for (const e of eng.state.entities) {
      if (!e.alive || !(e.isPlayer || eng.state.crownId === e.id)) continue;
      g.beginPath(); g.arc(...at(e), e.isPlayer ? 8 : 6, 0, 7); g.fillStyle = e.isPlayer ? '#4E3B54' : '#F2B53C'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    }
  }
}
