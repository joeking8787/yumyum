import { CONFIG } from '../game/config';
import type { Engine } from '../game/engine';
import { fromBase64Url, toBase64Url } from '../ghosts/replay';
import type { GameModeId, MapSize, PatternId } from '../game/types';

/*
 * Two phones on one Wi-Fi network or hotspot, no internet. The whole SDP boils down to a few
 * values, so only those go in the QR code and the far side rebuilds the rest.
 * Signal text: YYO|ufrag|pwd|fingerprint|ip:port;ip:port   (YYA for the answer)
 */
export function packSdp(sdp: string, kind: 'offer' | 'answer'): string {
  const get = (k: string): string => new RegExp(`^a=${k}:(.+)$`, 'm').exec(sdp)?.[1].trim() ?? '';
  const print = get('fingerprint').replace(/^sha-256 /i, '').split(':').map((h) => parseInt(h, 16));
  const hosts: string[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)) {
    if (m[1] !== '127.0.0.1' && m[1] !== '::1') hosts.push(`${m[1]}~${m[2]}`);
  }
  // IPv4 first: hotspots nearly always use it.
  hosts.sort((a, b) => +a.includes(':') - +b.includes(':'));
  if (print.length !== 32 || !get('ice-ufrag') || !hosts.length) throw new Error('No local network found. Turn on Wi-Fi or a hotspot, then try again.');
  return [kind === 'offer' ? 'YYO' : 'YYA', get('ice-ufrag'), get('ice-pwd'), toBase64Url(Uint8Array.from(print)), hosts.slice(0, 4).join(';')].join('|');
}

export function unpackSdp(text: string, kind: 'offer' | 'answer'): string {
  const [tag, ufrag, pwd, fp, hosts] = text.replace(/\s+/g, '').split('|');
  const ok = tag === (kind === 'offer' ? 'YYO' : 'YYA') && /^[\w+/]{4,256}$/.test(ufrag) && /^[\w+/]{22,256}$/.test(pwd) && /^[\w-]{43}$/.test(fp)
    && /^([\w.:-]+~\d{1,5})(;[\w.:-]+~\d{1,5}){0,3}$/.test(hosts);
  if (!ok) throw new Error(tag === 'YYO' || tag === 'YYA' ? 'That is the other step’s code. Check whose turn it is to scan.' : 'That is not a YumYum code.');
  const print = [...fromBase64Url(fp)].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  return ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${print}`, `a=setup:${kind === 'offer' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
    ...hosts.split(';').map((h, i) => { const [ip, port] = h.split('~'); return `a=candidate:${i + 1} 1 udp ${2113937151 - i} ${ip} ${port} typ host`; }), 'a=end-of-candidates', ''].join('\r\n');
}

export interface Roster { mode: GameModeId; size: MapSize; seed: number; actors: { name: string; face?: string; creatureId: string; color: string; pattern: PatternId; human: boolean }[]; }
/** Goes up whenever two phones on different builds could no longer share a match. */
export const NET_VERSION = 4;
export type Control =
  /** Older builds send no name or face, and ignore ours. */
  | { t: 'hello'; v?: number; creatureId: string; name?: string; face?: string }
  | { t: 'start'; v?: number; roster: Roster }
  | { t: 'over'; reason: string }
  | { t: 'pause'; on: boolean };

/** One peer connection with a fast lossy channel for play and a reliable one for match control. */
export class Peer {
  onOpen = (): void => undefined;
  onState = (_live: boolean): void => undefined;
  onControl = (_m: Control): void => undefined;
  onData = (_d: DataView): void => undefined;
  private readonly pc = new RTCPeerConnection({ iceServers: [] });
  private readonly fast: RTCDataChannel;
  private readonly ctl: RTCDataChannel;
  private closed = false;

  constructor() {
    this.fast = this.pc.createDataChannel('play', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    this.ctl = this.pc.createDataChannel('ctl', { negotiated: true, id: 1 });
    this.fast.binaryType = 'arraybuffer';
    const ready = (): void => { if (this.fast.readyState === 'open' && this.ctl.readyState === 'open') this.onOpen(); };
    this.fast.onopen = this.ctl.onopen = ready;
    this.fast.onmessage = (e) => { if (e.data instanceof ArrayBuffer) this.onData(new DataView(e.data)); };
    this.ctl.onmessage = (e) => { try { this.onControl(JSON.parse(String(e.data)) as Control); } catch { /* ignore a malformed message */ } };
    this.ctl.onclose = () => { if (!this.closed) this.onState(false); };
    this.pc.onconnectionstatechange = () => {
      if (this.closed) return;
      const s = this.pc.connectionState;
      if (s === 'connected') this.onState(true); else if (s === 'disconnected' || s === 'failed' || s === 'closed') this.onState(false);
    };
  }
  private async gathered(): Promise<string> {
    if (this.pc.iceGatheringState !== 'complete') await new Promise<void>((done) => {
      const t = setTimeout(done, 4000);
      this.pc.addEventListener('icegatheringstatechange', () => { if (this.pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
    return this.pc.localDescription?.sdp ?? '';
  }
  async offer(): Promise<string> { await this.pc.setLocalDescription(await this.pc.createOffer()); return packSdp(await this.gathered(), 'offer'); }
  async answer(offer: string): Promise<string> {
    await this.pc.setRemoteDescription({ type: 'offer', sdp: unpackSdp(offer, 'offer') });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return packSdp(await this.gathered(), 'answer');
  }
  async accept(answer: string): Promise<void> { await this.pc.setRemoteDescription({ type: 'answer', sdp: unpackSdp(answer, 'answer') }); }
  control(m: Control): void { if (this.ctl.readyState === 'open') this.ctl.send(JSON.stringify(m)); }
  /** Drops the packet when the link is backed up; the next one supersedes it anyway. */
  send(b: ArrayBuffer): void { if (this.fast.readyState === 'open' && this.fast.bufferedAmount < 65536) this.fast.send(b); }
  close(): void { this.closed = true; this.pc.close(); }
}

/*
 * Snapshot (host to guest), little endian:
 *   u32 seq, u32 base, u16 elapsed/10ms, u8 crown, u8 count,
 *   per actor: u8 flags(1 alive, 2 trailing, then 6 bits of boost), u8 heading, i16 x, i16 y, u8 kills, u8 shield/20ms
 *   then rows changed since `base`: u16 row, u8 runs, runs x (u8 length-1, u8 owner)
 * `base` is the newest snapshot the guest has confirmed, so lost packets heal by themselves.
 */
const HEAD = 12, ACTOR = 8;

export class HostLink {
  private seq = 0;
  private acked = 0;
  private readonly rowSeq: Uint32Array;
  private readonly lastRow: Uint32Array;
  heading = -1;
  lastHeard = 0;
  private inputSeq = 0;
  constructor(private readonly eng: Engine) {
    this.rowSeq = new Uint32Array(eng.grid.n).fill(1);
    this.lastRow = eng.grid.rowStamp.slice();
  }
  snapshot(): ArrayBuffer {
    const { grid, state } = this.eng, n = grid.n, seq = ++this.seq;
    for (let y = 0; y < n; y++) if (grid.rowStamp[y] !== this.lastRow[y]) { this.lastRow[y] = grid.rowStamp[y]; this.rowSeq[y] = seq; }
    const out: number[] = [];
    for (let y = 0; y < n; y++) {
      if (this.rowSeq[y] <= this.acked && this.acked) continue;
      const at = out.length;
      out.push(y & 255, y >> 8, 0);
      let runs = 0;
      for (let x = 0; x < n;) {
        const v = grid.cells[y * n + x];
        let k = 1;
        while (k < 256 && x + k < n && grid.cells[y * n + x + k] === v) k++;
        out.push(k - 1, v); runs++; x += k;
      }
      // At most 256 runs fit in a 256-cell row; 0 stands for 256.
      out[at + 2] = runs & 255;
    }
    const es = state.entities, buf = new ArrayBuffer(HEAD + es.length * ACTOR + out.length), d = new DataView(buf);
    d.setUint32(0, seq, true); d.setUint32(4, this.acked, true); d.setUint16(8, Math.min(65535, state.elapsedSec * 100), true);
    d.setUint8(10, state.crownId ?? 0); d.setUint8(11, es.length);
    es.forEach((e, i) => {
      const o = HEAD + i * ACTOR;
      d.setUint8(o, (e.alive ? 1 : 0) | (e.trail.length ? 2 : 0) | (Math.round(e.boost * 63) << 2));
      d.setUint8(o + 1, Math.round((e.angle + Math.PI) / (2 * Math.PI) * 256) & 255);
      d.setInt16(o + 2, Math.round(e.x * 8), true); d.setInt16(o + 4, Math.round(e.y * 8), true);
      d.setUint8(o + 6, Math.min(255, e.kills)); d.setUint8(o + 7, Math.min(255, e.shieldTimer * 50));
    });
    new Uint8Array(buf, HEAD + es.length * ACTOR).set(out);
    return buf;
  }
  /** Guest packet: u32 seq, u32 acked snapshot, u8 heading byte. */
  receive(d: DataView, now: number): void {
    if (d.byteLength !== 9) return;
    this.lastHeard = now;
    this.acked = Math.max(this.acked, Math.min(this.seq, d.getUint32(4, true)));
    const s = d.getUint32(0, true);
    if (s > this.inputSeq) { this.inputSeq = s; this.heading = d.getUint8(8); }
  }
}

interface Net { x: number; y: number; angle: number; }
/** Mirrors the host's match. The guest's own critter is predicted; everyone else is interpolated. */
export class GuestLink {
  private seq = 0;
  private sent = 0;
  private readonly to: Net[];
  lastHeard = 0;
  ready = false;
  heading = 0;
  constructor(private readonly eng: Engine, readonly me: number) {
    this.to = eng.state.entities.map(() => ({ x: 0, y: 0, angle: 0 }));
  }
  input(byte: number): ArrayBuffer {
    this.heading = byte;
    const d = new DataView(new ArrayBuffer(9));
    d.setUint32(0, ++this.sent, true); d.setUint32(4, this.seq, true); d.setUint8(8, byte);
    return d.buffer as ArrayBuffer;
  }
  receive(d: DataView, now: number): void {
    const { grid, state } = this.eng, es = state.entities, n = grid.n;
    if (d.byteLength < HEAD || d.getUint8(11) !== es.length) return;
    const seq = d.getUint32(0, true), base = d.getUint32(4, true);
    // Old, or built on a snapshot we never got.
    if (seq <= this.seq || base > this.seq) return;
    this.lastHeard = now;
    let o = HEAD + es.length * ACTOR;
    while (o + 3 <= d.byteLength) {
      const y = d.getUint16(o, true), runs = d.getUint8(o + 2) || 256;
      o += 3;
      if (y >= n) return;
      for (let r = 0, x = 0; r < runs && o + 2 <= d.byteLength; r++, o += 2) {
        const v = d.getUint8(o + 1);
        for (let k = d.getUint8(o); k >= 0 && x < n; k--, x++) grid.set(y * n + x, v);
      }
    }
    grid.total = n * n - grid.counts[255];
    this.seq = seq;
    state.elapsedSec = d.getUint16(8, true) / 100;
    const crown = d.getUint8(10);
    if (crown && crown !== state.crownId) this.eng.events.push({ t: 'crown', id: crown });
    state.crownId = crown || null;
    es.forEach((e, i) => {
      const p = HEAD + i * ACTOR, flags = d.getUint8(p), alive = (flags & 1) === 1, t = this.to[i];
      t.angle = d.getUint8(p + 1) / 256 * 2 * Math.PI - Math.PI;
      t.x = d.getInt16(p + 2, true) / 8; t.y = d.getInt16(p + 4, true) / 8;
      e.kills = d.getUint8(p + 6); e.shieldTimer = d.getUint8(p + 7) / 50;
      const boost = (flags >> 2) / 63;
      if (!e.boost && boost && this.ready) this.eng.events.push({ t: 'boost', id: e.id });
      e.boost = boost;
      const had = e.cellCount;
      e.cellCount = grid.counts[e.id];
      if (e.alive && !alive) { this.eng.events.push({ t: 'kill', id: e.id, by: 0, x: t.x, y: t.y, pct: had / grid.total * 100, crown: false, land: 0 }); e.trail = []; }
      if (alive && (!e.alive || !this.ready)) { e.x = t.x; e.y = t.y; e.angle = t.angle; e.trail = []; this.eng.prev[i * 2] = t.x; this.eng.prev[i * 2 + 1] = t.y; }
      e.alive = alive;
      if (!(flags & 2) && e.trail.length) {
        e.trail = [];
        if (e.cellCount > had) { e.squashPhase = 1; this.eng.events.push({ t: 'capture', id: e.id, gain: (e.cellCount - had) / grid.total * 100, x: t.x, y: t.y }); }
      } else if ((flags & 2) && !e.trail.length) e.trail = [{ x: e.x, y: e.y }];
    });
    this.ready = true;
  }
  /** One 1/60 s of local motion between snapshots. */
  step(dt: number): void {
    const { state, prev } = this.eng, cap = CONFIG.TURN_RATE_CAP * dt;
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    for (const e of state.entities) {
      if (!e.alive) continue;
      const t = this.to[e.id - 1], p = e.id * 2 - 2, mine = e.id === this.me;
      prev[p] = e.x; prev[p + 1] = e.y;
      const speed = this.eng.speedOf(e), want = mine ? this.heading / 256 * 2 * Math.PI : t.angle, turn = Math.max(-cap, Math.min(cap, wrap(want - e.angle)));
      e.angle = wrap(e.angle + turn); e.turnRate = turn / dt;
      const vx = Math.cos(e.angle) * speed * dt, vy = Math.sin(e.angle) * speed * dt;
      // Carry the target forward too, then drift onto it. A big gap means a snap is kinder.
      t.x += Math.cos(t.angle) * speed * dt; t.y += Math.sin(t.angle) * speed * dt;
      e.x += vx; e.y += vy;
      const gap = Math.hypot(t.x - e.x, t.y - e.y), k = gap > 120 ? 1 : mine ? 0.06 : 0.2;
      e.x += (t.x - e.x) * k; e.y += (t.y - e.y) * k;
      const R = state.arenaRadius - CONFIG.HEAD_RADIUS, r = Math.hypot(e.x, e.y);
      if (r > R) { e.x *= R / r; e.y *= R / r; }
      const last = e.trail[e.trail.length - 1];
      if (last && Math.hypot(e.x - last.x, e.y - last.y) >= CONFIG.TRAIL_SAMPLE_SPACING) e.trail.push({ x: e.x, y: e.y });
    }
  }
}
