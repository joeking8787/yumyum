import { CONFIG } from '../game/config';

export interface Stick { ox: number; oy: number; x: number; y: number; }
/** Drags the stick's centre along when the thumb wanders, so reversing never takes a long swipe. */
const REACH = 56;
export function moveStick(s: Stick, x: number, y: number): void {
  s.x = x; s.y = y;
  const dx = x - s.ox, dy = y - s.oy, d = Math.hypot(dx, dy);
  if (d > REACH) { s.ox = x - dx * REACH / d; s.oy = y - dy * REACH / d; }
}
export function stickAngle(s: Stick): number | null {
  const dx = s.x - s.ox, dy = s.y - s.oy;
  return Math.hypot(dx, dy) < CONFIG.TOUCH_DEADZONE_PX ? null : Math.atan2(dy, dx);
}

/**
 * Two thumbs on one screen. Each pointer belongs to one player from touch-down to lift, so a
 * thumb that slides across the middle never steals the other player's stick.
 */
export class DualPointer {
  private readonly owner = new Map<number, 1 | 2>();
  readonly sticks: Record<1 | 2, Stick | null> = { 1: null, 2: null };

  /** Player 1 has the bottom (or left) half, player 2 the top (or right) half. */
  down(id: number, x: number, y: number, w: number, h: number): void {
    const slot = (h > w ? y > h / 2 : x < w / 2) ? 1 : 2;
    if (this.sticks[slot] || this.owner.has(id)) return;
    this.owner.set(id, slot);
    this.sticks[slot] = { ox: x, oy: y, x, y };
  }
  move(id: number, x: number, y: number): void {
    const slot = this.owner.get(id), s = slot && this.sticks[slot];
    if (s) moveStick(s, x, y);
  }
  /** Lift, cancel or lost capture: frees only that pointer's player. */
  up(id: number): void {
    const slot = this.owner.get(id);
    if (!slot) return;
    this.owner.delete(id);
    this.sticks[slot] = null;
  }
  reset(): void { this.owner.clear(); this.sticks[1] = this.sticks[2] = null; }
  angle(slot: 1 | 2): number | null { const s = this.sticks[slot]; return s ? stickAngle(s) : null; }
}
