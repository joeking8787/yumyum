import { CONFIG } from '../game/config';
import type { Vec2 } from '../game/types';
import { DualPointer, moveStick, stickAngle, type Stick } from './dualPointer';

const WASD: Record<string, [number, number]> = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };

/** Turns touches, mouse and keys into headings. A null heading means "keep going". */
export class Controls {
  readonly dual = new DualPointer();
  two = false;
  mode: 'joystick' | 'drag' = 'joystick';
  stick: Stick | null = null;
  /** Whether this match has a Use button. */
  useOn = false;
  private using = false;
  private pid = -1;
  private readonly keys = new Set<string>();
  private pointer: Vec2 | null = null;       // mouse position, or the finger in drag mode

  constructor(canvas: HTMLElement) {
    canvas.addEventListener('pointerdown', (e) => {
      if (this.two) {
        this.dual.down(e.pointerId, e.clientX, e.clientY, innerWidth, innerHeight);
      } else if (e.pointerType === 'mouse' || this.mode === 'drag') { this.pid = e.pointerId; this.pointer = { x: e.clientX, y: e.clientY }; }
      else if (!this.stick) { this.pid = e.pointerId; this.stick = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.two) this.dual.move(e.pointerId, e.clientX, e.clientY);
      else if (this.stick) { if (e.pointerId === this.pid) moveStick(this.stick, e.clientX, e.clientY); }
      else if (e.pointerType === 'mouse' || e.pointerId === this.pid) this.pointer = { x: e.clientX, y: e.clientY };
    });
    const up = (e: PointerEvent): void => {
      this.dual.up(e.pointerId);
      if (e.pointerId !== this.pid) return;
      this.pid = -1; this.stick = null;
      if (e.pointerType !== 'mouse') this.pointer = null;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(t, up);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'KeyE') {
        // Space still presses whichever button has the focus.
        if (!this.useOn || e.repeat || /^(BUTTON|INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
        this.pressUse(); e.preventDefault();
        return;
      }
      if (!(e.code in WASD || e.code in ARROWS)) return;
      this.keys.add(e.code); this.pointer = null;
      if ((e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'TEXTAREA') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** From the Use button or its keys. It waits here for the next steering sample. */
  pressUse(): void { this.using = this.useOn; }
  takeUse(): boolean { const u = this.using; this.using = false; return u; }

  reset(): void { this.using = false; this.keys.clear(); this.dual.reset(); this.stick = null; this.pointer = null; this.pid = -1; }

  private fromKeys(map: Record<string, [number, number]>): number | null {
    let x = 0, y = 0;
    for (const k of this.keys) { const v = map[k]; if (v) { x += v[0]; y += v[1]; } }
    return x || y ? Math.atan2(y, x) : null;
  }

  /** Heading for a lone player whose critter is at `at` on screen. */
  solo(at: Vec2): number | null {
    const k = this.fromKeys({ ...WASD, ...ARROWS });
    if (k !== null) return k;
    if (this.stick) return stickAngle(this.stick);
    if (!this.pointer) return null;
    const dx = this.pointer.x - at.x, dy = this.pointer.y - at.y;
    return Math.hypot(dx, dy) < CONFIG.MOUSE_DEADZONE_PX ? null : Math.atan2(dy, dx);
  }
  player(slot: 1 | 2): number | null { return this.fromKeys(slot === 1 ? WASD : ARROWS) ?? this.dual.angle(slot); }
}
