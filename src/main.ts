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
  let hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloading) { reloading = true; location.reload(); } hadWorker = true; });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (w: ServiceWorker | null): void => { if (w && navigator.serviceWorker.controller) app.offerUpdate(() => w.postMessage('SKIP_WAITING')); };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
    // Browsers don't reliably look for a new build on their own when the game opens.
    reg.update().catch(() => { /* offline */ });
  }).catch(() => { /* no offline copy here, e.g. inside a preview frame */ });
  app.findUpdate = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return () => location.reload();
    await reg.update();
    const w = reg.installing ?? reg.waiting;
    if (!w || !reg.active) return null;
    // Switch only once every file is in, so a dropped connection leaves the working copy alone.
    await new Promise<void>((done, fail) => {
      const check = (): void => { if (w.state === 'redundant') fail(new Error('Update did not install')); else if (w.state !== 'installing') done(); };
      w.addEventListener('statechange', check); check();
    });
    return () => w.postMessage('SKIP_WAITING');
  };
}
