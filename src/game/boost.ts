import { CONFIG } from './config';

/** How far a critter has built up its edge boost. */
export interface Boost {
  boost: number;     // 0..1
  edgeSec: number;   // time on the edge without a real break
  offSec: number;    // time since it last touched the edge
}

/** Ride the edge to fill the boost, leave it to spend it. Brief wobbles hold everything still. */
export function stepBoost(b: Boost, onEdge: boolean, dt: number): void {
  if (onEdge) {
    b.offSec = 0; b.edgeSec += dt;
    // Anything left in the tank means the wait was already served.
    if (b.boost > 0 || b.edgeSec >= CONFIG.BOOST_DELAY_SEC) b.boost = Math.min(1, b.boost + dt / CONFIG.BOOST_RAMP_SEC);
    return;
  }
  b.offSec += dt;
  if (b.offSec <= CONFIG.BOOST_GRACE_SEC) return;
  b.edgeSec = 0;
  b.boost = Math.max(0, b.boost - dt / CONFIG.BOOST_FADE_SEC);
}
