import { CONFIG } from './config';
import type { Entity, Vec2 } from './types';

export function segDistSq(px: number, py: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  let t = len ? ((px - a.x) * dx + (py - a.y) * dy) / len : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - a.x - dx * t, ey = py - a.y - dy * t;
  return ex * ex + ey * ey;
}

function hits(x: number, y: number, trail: readonly Vec2[], from: number, to: number, r: number): boolean {
  const reach = r + CONFIG.TRAIL_SAMPLE_SPACING * 2;
  for (let i = from + 1; i < to; i++) {
    const b = trail[i];
    if (Math.abs(b.x - x) > reach || Math.abs(b.y - y) > reach) continue;
    if (segDistSq(x, y, trail[i - 1], b) < r * r) return true;
  }
  return false;
}

/** Does `head` touch the active trail of `owner`? */
export function cutsTrail(head: Entity, owner: Entity): boolean {
  return hits(head.x, head.y, owner.trail, 0, owner.trail.length, CONFIG.HEAD_RADIUS + CONFIG.TRAIL_COLLISION_THICKNESS / 2);
}

/** Self hit, ignoring the last 18 samples, and the first few so coming home beside the exit is safe. */
export function cutsSelf(e: Entity): boolean {
  return hits(e.x, e.y, e.trail, 3, e.trail.length - CONFIG.SELF_HIT_IGNORE_SAMPLES, CONFIG.TRAIL_COLLISION_THICKNESS);
}

export function headOn(a: Entity, b: Entity): boolean {
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy < CONFIG.HEAD_ON_DISTANCE * CONFIG.HEAD_ON_DISTANCE;
}
