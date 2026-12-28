/** Every sound is synthesised. Nothing plays until the first tap unlocks the AudioContext. */
export class Sfx {
  on = true;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hum: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private wantHum = false;

  unlock(): void {
    if (this.ctx) { if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined); return; }
    try {
      const c = this.ctx = new AudioContext();
      const comp = c.createDynamicsCompressor();
      this.out = c.createGain(); this.out.gain.value = 0.35;
      this.out.connect(comp).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.ambient(this.wantHum);
    } catch { this.ctx = null; }
  }
  /** Quiets everything while the game is hidden. */
  sleep(): void { void this.ctx?.suspend().catch(() => undefined); }

  private tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to = f): void {
    const c = this.ctx;
    if (!c || !this.out || !this.on) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  private puff(vol: number, f: number): void {
    const c = this.ctx;
    if (!c || !this.out || !this.noise || !this.on) return;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f / 3, t + 0.2); b.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    s.connect(b).connect(g).connect(this.out); s.start(t); s.stop(t + 0.25);
  }

  /** C5 to C6, longer and brighter for bigger bites. */
  capture(pct: number): void {
    const notes = [523, 587, 659, 784, 880, 1047], n = Math.min(6, 2 + Math.floor(pct * 1.5));
    for (let i = 0; i < n; i++) { this.tone(notes[i], i * 0.05, 0.18, 'triangle', 0.4); this.tone(notes[i] * 2, i * 0.05, 0.1, 'sine', 0.1); }
  }
  boop(own: boolean): void { this.tone(own ? 420 : 620, 0, 0.2, 'square', 0.13, own ? 110 : 190); this.puff(0.45, 1600); }
  crown(): void { [784, 988, 1175].forEach((f, i) => this.tone(f, i * 0.07, 0.3, 'triangle', 0.3)); }
  boost(): void { this.tone(330, 0, 0.35, 'triangle', 0.28, 990); }
  victory(): void {
    [[523, 659, 784], [587, 740, 880], [659, 831, 988], [784, 988, 1175, 1568]].forEach((ch, i) => ch.forEach((f) => this.tone(f, i * 0.2, i === 3 ? 1.1 : 0.3, 'triangle', 0.24)));
  }
  tap(): void { this.tone(700, 0, 0.07, 'sine', 0.25, 950); }
  coin(): void { this.tone(988, 0, 0.08, 'triangle', 0.3); this.tone(1319, 0.08, 0.22, 'triangle', 0.3); }
  tick(): void { this.tone(880, 0, 0.06, 'square', 0.08); }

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
