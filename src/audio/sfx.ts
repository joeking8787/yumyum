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

/** Mouth shapes: three resonances in Hz, how strong each is, and how loud the whole sound is. */
const MOUTH = {
  a: [800, 1200, 2700, 1, 0.7, 0.3, 1], e: [530, 1850, 2550, 1, 0.55, 0.35, 0.9], u: [330, 850, 2300, 1.1, 0.5, 0.06, 0.85],
  l: [360, 1150, 2700, 0.8, 0.2, 0.1, 0.4], y: [290, 2250, 2950, 0.9, 0.5, 0.35, 0.6], uh: [680, 1250, 2600, 1, 0.75, 0.3, 1], m: [260, 1000, 2200, 1.2, 0.05, 0.02, 0.5],
};
/** [seconds, shape]. Repeating a shape holds it. */
type Lips = [number, keyof typeof MOUTH][];
interface Voice { at: number; dur: number; vol: number; lips: Lips; pitch: [number, number][]; size: number; singers: number[]; vibrato: number; to: AudioNode; }

interface Hiss { gain: GainNode; band: BiquadFilterNode; level: number; }

/** Every sound is synthesised. Nothing plays until the first tap unlocks the AudioContext. */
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
  private hall: ConvolverNode | null = null;
  private lastVictory = -Infinity;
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
    } catch { this.ctx = null; }
  }
  /** Quiets everything while the game is hidden. */
  sleep(): void { this.asleep = true; void this.ctx?.suspend().catch(() => undefined); }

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
  /** A sung or spoken voice: buzzing vocal cords shaped by a moving mouth. */
  private voice(v: Voice): void {
    const now = this.now();
    if (now === null) return;
    const c = this.ctx!, t = now + v.at, cords = c.createGain(), end = t + v.dur + 0.05;
    cords.gain.value = 1 / v.singers.length;
    for (const cents of v.singers) {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.detune.value = cents; o.frequency.setValueAtTime(v.pitch[0][1], t);
      for (const [at, f] of v.pitch) o.frequency.linearRampToValueAtTime(f, t + at);
      if (v.vibrato) {
        const l = c.createOscillator(), depth = c.createGain();
        l.frequency.value = 5.2 + cents / 40; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(v.vibrato, t + v.dur * 0.7);
        l.connect(depth).connect(o.detune); l.start(t); l.stop(end);
      }
      o.connect(cords); o.start(t); o.stop(end);
    }
    const last = v.lips[v.lips.length - 1][0];
    for (let k = 0; k < 3; k++) {
      const b = c.createBiquadFilter(), g = c.createGain();
      b.type = 'bandpass'; b.Q.value = [4, 7, 9][k]; g.gain.setValueAtTime(0, t); b.frequency.setValueAtTime(MOUTH[v.lips[0][1]][k] * v.size, t);
      for (const [at, shape] of v.lips) { const m = MOUTH[shape]; b.frequency.linearRampToValueAtTime(m[k] * v.size, t + at); g.gain.linearRampToValueAtTime(m[k + 3] * m[6] * v.vol, t + at); }
      g.gain.linearRampToValueAtTime(0, Math.max(t + last + 0.01, t + v.dur));
      cords.connect(b).connect(g).connect(v.to);
    }
  }
  /** A small stone hall for the choir, made the first time it sings. */
  private room(): AudioNode {
    if (!this.hall) {
      const c = this.ctx!, len = Math.floor(c.sampleRate * 0.9), buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      this.hall = c.createConvolver(); this.hall.buffer = buf;
      const wet = c.createGain(); wet.gain.value = 0.4; this.hall.connect(wet).connect(this.out!);
    }
    return this.hall;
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
    if (who === 'win') { this.thump(0, 0.8); this.pop(0, vary(520), 0.4); this.yum(); this.crackle(0.02, 0.2, 7, 0.4, 3000, 6500); return; }
    this.thump(0, 0.22); this.pop(0, vary(420), 0.3); this.crackle(0.04, 0.2, 4, 0.2, 3000, 6500);
  }
  /** "Yum yum!" in a tiny voice, the second one higher. */
  private yum(): void {
    const tune = vary(1, 0.05);
    [[0.03, 330], [0.35, 410]].forEach(([at, f]) => this.voice({
      at, dur: 0.31, vol: 1.5, size: 1.28, singers: [0], vibrato: 0, to: this.out!,
      lips: [[0.012, 'y'], [0.06, 'y'], [0.115, 'uh'], [0.175, 'uh'], [0.21, 'm'], [0.27, 'm']],
      pitch: [[0, f * tune], [0.12, f * 1.22 * tune], [0.31, f * 0.92 * tune]],
    }));
  }
  crown(): void { [784, 988, 1175, 1568].forEach((f, i) => { this.marimba(i * 0.075, f, 0.55, 0.5); this.thump(i * 0.075, 0.25, 380); }); }
  /** A four-part choir sings "Hallelujah!" to Handel's 1741 tune. */
  victory(): void {
    const now = this.now();
    if (now === null || now - this.lastVictory < 3) return;     // a full clear and the result screen both ask for it
    this.lastVictory = now;
    const bus = this.ctx!.createGain();
    bus.connect(this.out!); bus.connect(this.room());
    // Soprano, alto, tenor and bass, one note for each of Hal-le-lu-jah.
    for (const [a, b, c, d, vol, size] of [[587.3, 440, 493.9, 440, 0.6, 1.12], [440, 370, 392, 370, 0.5, 1.08], [370, 293.7, 293.7, 293.7, 0.5, 0.98], [146.8, 146.8, 196, 146.8, 0.65, 0.92]]) {
      this.voice({
        at: 0.03, dur: 2.4, vol, size, singers: [-11, 0, 9], vibrato: 16, to: bus,
        lips: [[0.04, 'a'], [0.42, 'a'], [0.49, 'l'], [0.55, 'l'], [0.61, 'e'], [0.76, 'e'], [0.83, 'l'], [0.89, 'l'], [0.96, 'u'], [1.12, 'u'], [1.19, 'y'], [1.25, 'y'], [1.33, 'a'], [2.05, 'a']],
        pitch: [[0, a], [0.5, a], [0.54, b], [0.84, b], [0.88, c], [1.18, c], [1.23, d]],
      });
    }
    this.paper(0, 0.09, 0.5, 1300, 1100, 1, 0.03);              // the breath of the H
    for (const at of [0.03, 1.25]) this.thump(at, 0.6, 220);
  }
  tap(): void { this.pop(0, vary(760), 0.8); this.thump(0, 0.4, 420); }
  coin(): void { this.thump(0, 0.35, 480); for (const [f, at] of [[1568, 0], [2093, 0.075]]) { this.tone(f, at, 0.28, 'sine', 0.42); this.tone(f * 2.76, at, 0.09, 'sine', 0.16); } }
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
