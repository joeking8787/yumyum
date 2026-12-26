import './style.css';
import { App } from './app';

const app = new App();
let last = performance.now();
function frame(now: number): void {
  const raw = (now - last) / 1000;
  last = now;
  // Queue the next frame first, so one bad frame can never freeze the game.
  requestAnimationFrame(frame);
  app.frame(Math.max(0, raw));
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => app.visibility(document.hidden));
window.addEventListener('pagehide', () => app.commit());
window.addEventListener('resize', () => app.resize());

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // An update waits until the player taps the banner on the menu, so it never lands mid-match.
  let reloading = false;
  const hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (w: ServiceWorker | null): void => { if (w && navigator.serviceWorker.controller) app.offerUpdate(() => w.postMessage('SKIP_WAITING')); };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
  }).catch(() => { /* no offline copy here, e.g. inside a preview frame */ });
}
