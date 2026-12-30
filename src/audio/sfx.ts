import hallelujahUrl from './voices/hallelujah.mp3';
import heyUrl from './voices/hey.mp3';
import yumUrl from './voices/yum.mp3';

const PENTATONIC = [0, 2, 4, 7, 9];
/** Notes of a pentatonic scale, counted from C5. Any run of them sounds sweet. */
const note = (i: number): number => 523.25 * 2 ** (Math.floor(i / 5) + PENTATONIC[((i % 5) + 5) % 5] / 12);
/** The climbing pops for a captured loop: bigger bites start deeper and run longer, streaks start higher. */
export function biteNotes(gain: number, streak: number): number[] {
  const size = Math.min(6, Math.floor(Math.sqrt(Math.max(0, gain)) * 1.7));
  return Array.from({ length: 3 + size }, (_, i) => note(i + streak - Math.ceil(size * 0.7)));
}
/** Counts captures made in quick succession, from 0 to 7. */
export class Streak {
  private n = -1;
  private last = -Infinity;
  hit(now: number): number { this.n = now - this.last <= 6 ? Math.min(7, this.n + 1) : 0; this.last = now; return this.n; }
  reset(): void { this.last = -Infinity; }
}
const vary = (f: number, by = 0.04): number => f * (1 + (Math.random() * 2 - 1) * by);

type Clip = 'yum' | 'hallelujah' | 'hey';

interface Hiss { gain: GainNode; band: BiquadFilterNode; level: number; }

/** Everything but the voices is synthesised. Nothing plays until the first tap unlocks the AudioContext. */
export class Sfx {
  on = true;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hum: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wantHum = false;
  private asleep = false;
  private glide: Hiss | null = null;
  private wind: Hiss | null = null;
  private drawing = 0;
  private lastPeel = -1;
  private readonly clips: Partial<Record<Clip, AudioBuffer>> = {};
  /** Settles once the recordings are ready to play. */
  ready: Promise<unknown> = Promise.resolve();
  private song: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly streak = new Streak();

  unlock(): void {
    this.asleep = false;
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined); return; }
    try {
      const c = this.ctx = new AudioContext();
      // Punch: a compressor slow enough to let each hit through, then a soft ceiling so nothing clips.
      const comp = c.createDynamicsCompressor(), ceiling = c.createWaveShaper();
      comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.012; comp.release.value = 0.12;
      ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.92 * Math.tanh((i / 512 - 1) * 1.5) / Math.tanh(1.5));
      this.out = c.createGain(); this.out.gain.value = 0.6;
      this.out.connect(comp).connect(ceiling).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.glide = this.hiss(2600, 0.7); this.wind = this.hiss(400, 0.9);
      this.ambient(this.wantHum);
      this.ready = Promise.all([this.load('yum', yumUrl), this.load('hallelujah', hallelujahUrl), this.load('hey', heyUrl)]);
    } catch { this.ctx = null; }
  }
  /** Quiets everything while the game is hidden. */
  sleep(): void { this.hush(); this.asleep = true; void this.ctx?.suspend().catch(() => undefined); }

  // ---- building blocks -------------------------------------------------------

  /** The clock, or null when nothing should play. Sounds started while asleep would all burst out on waking. */
  private now(): number | null { return this.ctx && this.out && this.on && !this.asleep ? this.ctx.currentTime : null; }
  private envelope(t: number, dur: number, vol: number, attack: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out!);
    return g;
  }
  private tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to = f, attack = 0.005): void {
    const now = this.now();
    if (now === null) return;
    const o = this.ctx!.createOscillator(), t = now + at;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    o.connect(this.envelope(t, dur, vol, attack)); o.start(t); o.stop(t + dur + 0.02);
  }
  /** A breath of filtered noise: the paper in every sound. */
  private paper(at: number, dur: number, vol: number, f: number, to = f, q = 1, attack = 0.002): void {
    const now = this.now();
    if (now === null) return;
    const s = this.ctx!.createBufferSource(), b = this.ctx!.createBiquadFilter(), t = now + at;
    s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(b).connect(this.envelope(t, dur, vol, attack)); s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.02);
  }
  /** Random crackles, as when a sheet is scrunched or torn into bits. */
  private crackle(at: number, span: number, n: number, vol: number, lo: number, hi: number): void {
    for (let i = 0; i < n; i++) this.paper(at + Math.random() * span, 0.015 + Math.random() * 0.03, vol * (0.4 + Math.random() * 0.6) * (1 - i / n * 0.6), lo + Math.random() * (hi - lo), undefined, 2);
  }
  /** A bubble: the pitch leaps up as it bursts. */
  private pop(at: number, f: number, vol: number): void {
    this.tone(f * 0.62, at, 0.085, 'sine', vol, f * 1.25, 0.004); this.paper(at, 0.012, vol * 0.35, 3800);
  }
  private marimba(at: number, f: number, vol: number, ring = 0.5): void {
    this.tone(f, at, ring, 'sine', vol, f, 0.004); this.tone(f * 4, at, ring * 0.25, 'sine', vol * 0.22, f * 4, 0.003); this.paper(at, 0.015, vol * 0.25, 1800);
  }
  /** The body of a hit: a quick drop, pitched high enough for phone speakers. */
  private thump(at: number, vol: number, f = 260): void { this.tone(f, at, 0.1, 'triangle', vol, f / 3.2, 0.002); this.paper(at, 0.008, vol * 0.7, 3200); }
  /** Plays a recording. Null means it hasn't loaded, so the caller can fall back. */
  private play(clip: Clip, at: number, vol: number, rate = 1): { source: AudioBufferSourceNode; gain: GainNode } | null {
    const now = this.now(), buffer = this.clips[clip];
    if (now === null || !buffer) return null;
    const source = this.ctx!.createBufferSource(), gain = this.ctx!.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = vol;
    source.connect(gain).connect(this.out!); source.start(now + at);
    return { source, gain };
  }
  private async load(clip: Clip, url: string): Promise<void> {
    try { this.clips[clip] = await this.ctx!.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch { /* the game plays on without it */ }
  }
  private hiss(f: number, q: number): Hiss {
    const c = this.ctx!, s = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain();
    s.buffer = this.noise; s.loop = true; band.type = 'bandpass'; band.frequency.value = f; band.Q.value = q; gain.gain.value = 0;
    s.connect(band).connect(gain).connect(this.out!); s.start(0, q);
    return { gain, band, level: 0 };
  }
  private level(h: Hiss | null, level: number, f: number): void {
    if (!h || !this.ctx || Math.abs(level - h.level) < 0.002 && (level > 0 || h.level === 0)) return;
    h.level = level;
    h.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05); h.band.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }

  // ---- the game's sounds -----------------------------------------------------

  /** Call every frame with how many of this device's critters are drawing and their best boost, or nothing while paused. */
  motion(drawing?: number, boost = 0): void {
    if (!this.on) this.hush();
    const now = this.now(), live = now !== null && drawing !== undefined;
    this.level(this.glide, live && drawing > 0 ? 0.008 : 0, 2600);
    this.level(this.wind, live ? boost * 0.12 : 0, 350 + boost * 1100);
    if (drawing === undefined) return;       // remember who was drawing, so resuming doesn't peel again
    if (now !== null && drawing > this.drawing && now - this.lastPeel > 0.25) { this.lastPeel = now; this.peel(); }
    this.drawing = drawing;
  }
  peel(): void { this.thump(0, 0.25, 420); this.paper(0, 0.2, 1.1, vary(900), vary(3400), 1.4, 0.06); this.crackle(0.03, 0.1, 4, 0.5, 2500, 5000); }
  capture(gain: number): void {
    const now = this.now();
    if (now === null) return;
    const notes = biteNotes(gain, this.streak.hit(now)), tune = vary(1, 0.008);
    this.paper(0, 0.035, 0.7, vary(2400), 1200, 0.8); this.thump(0, 0.8);
    notes.forEach((f, i) => { this.pop(0.045 + i * 0.052, f * tune, 0.6); this.tone(f * tune, 0.05 + i * 0.052, 0.2, 'sine', 0.13); });
    this.marimba(0.045 + notes.length * 0.052, notes[notes.length - 1] * tune, 0.28, 0.45);
    if (gain >= 8) this.tone(150, 0, 0.32, 'triangle', 0.9, 55);
  }
  boop(who: 'me' | 'win' | 'near'): void {
    if (who === 'me') {
      this.streak.reset();
      this.thump(0, 1.1, 300);
      this.crackle(0, 0.3, 14, 1.1, 1200, 4200); this.tone(vary(330), 0.03, 0.42, 'triangle', 0.6, 75, 0.015);
      return;
    }
    if (who === 'win') { this.thump(0, 0.8); this.pop(0, vary(520), 0.4); this.play('yum', 0.02, 1, vary(1, 0.04)); this.crackle(0.02, 0.2, 7, 0.4, 3000, 6500); return; }
    this.thump(0, 0.22); this.pop(0, vary(420), 0.3); this.crackle(0.04, 0.2, 4, 0.2, 3000, 6500);
  }
  /** "Hey!", with no thump, because it would swallow the H. */
  crown(): void { if (!this.play('hey', 0, 1.1)) this.chimes(); }
  /** Stands in for a recording that hasn't loaded. */
  private chimes(): void { [784, 988, 1175, 1568].forEach((f, i) => { this.marimba(i * 0.075, f, 0.55, 0.5); this.thump(i * 0.075, 0.25, 380); }); }
  /** The kick as an edge boost starts; the whoosh in motion() carries on from here. */
  boost(): void { this.thump(0, 0.6, 300); this.tone(330, 0, 0.32, 'triangle', 0.4, 990, 0.02); this.paper(0, 0.35, 0.8, 500, 2400, 1, 0.12); }
  /** The "Hallelujah!" song, about 7 seconds. */
  victory(): void {
    if (this.now() === null || this.song) return;               // a full clear and the result screen both ask for it
    const song = this.song = this.play('hallelujah', 0, 1);
    if (!song) { this.chimes(); return; }
    this.thump(0, 0.5, 220);
    song.source.onended = () => { if (this.song === song) this.song = null; };
  }
  /** Fades the song out early, for a new match or when sound is switched off. */
  hush(): void {
    if (!this.song || !this.ctx) return;
    const { source, gain } = this.song, t = this.ctx.currentTime;
    this.song = null;
    gain.gain.setTargetAtTime(0, t, 0.06); source.stop(t + 0.4);
  }
  tap(): void { this.pop(0, vary(760), 0.8); this.thump(0, 0.4, 420); }
  coin(): void { this.thump(0, 0.35, 480); for (const [f, at] of [[1568, 0], [2093, 0.075]]) { this.tone(f, at, 0.28, 'sine', 0.42); this.tone(f * 2.76, at, 0.09, 'sine', 0.16); } }
  /** Unwrapping a snack parcel. */
  pickup(): void { this.thump(0, 0.35, 460); this.crackle(0, 0.14, 6, 0.6, 2200, 5200); this.pop(0.05, 620, 0.5); this.pop(0.12, 930, 0.5); }
  /** Tissue paper puffing up into a bubble. */
  bubble(): void { this.paper(0, 0.3, 0.7, 700, 2600, 1.2, 0.12); this.tone(300, 0, 0.34, 'sine', 0.55, 880, 0.05); this.pop(0.28, 990, 0.4); }
  /** A quick bite, then a rising whizz. */
  zoom(): void { this.thump(0, 0.6, 340); this.crackle(0, 0.08, 4, 0.7, 1800, 4000); this.tone(260, 0.05, 0.4, 'triangle', 0.45, 1300, 0.03); this.paper(0.05, 0.42, 0.8, 600, 3600, 1, 0.1); }
  /** Three wet plops. */
  jam(): void { [0, 0.09, 0.18].forEach((at, i) => { this.tone(300 - i * 45, at, 0.13, 'sine', 0.7, 110, 0.004); this.paper(at, 0.07, 0.6, 700, 300, 1.2); }); }
  finalLap(): void { [659, 784, 988, 1319].forEach((f, i) => { this.marimba(i * 0.11, f, 0.5, 0.4); this.thump(i * 0.11, 0.3, 380); }); }
  /** A slow drum, falling. */
  suddenDeath(): void { [440, 349, 262].forEach((f, i) => { this.thump(i * 0.2, 0.9, 240); this.tone(f, i * 0.2, 0.34, 'triangle', 0.5, f * 0.97, 0.01); }); this.crackle(0.4, 0.3, 8, 0.6, 1200, 4200); }
  /** Quieter, for every second of the Final Lap. */
  softTick(): void { this.thump(0, 0.12, 520); this.tone(980, 0, 0.05, 'sine', 0.28, 800, 0.002); }
  tick(): void { this.thump(0, 0.35, 520); this.tone(1150, 0, 0.05, 'sine', 0.75, 900, 0.002); this.tone(2650, 0, 0.02, 'sine', 0.12); this.paper(0, 0.01, 0.2, 2200); }

  ambient(on: boolean): void {
    this.wantHum = on;
    const c = this.ctx;
    if (!c || !this.out) return;
    if (on && !this.hum) {
      this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(this.out);
      for (const [f, v] of [[131, 0.5], [196, 0.3], [262, 0.2], [330, 0.12]]) {
        const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
        o.frequency.value = f; g.gain.value = v * 0.3; l.frequency.value = 0.07 + f / 4000; lg.gain.value = v * 0.18;
        l.connect(lg).connect(g.gain); o.connect(g).connect(this.hum); o.start(); l.start();
      }
    }
    this.hum?.gain.setTargetAtTime(on && this.on ? 0.4 : 0, c.currentTime, 0.6);
  }
}
