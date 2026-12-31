import { Sfx } from './audio/sfx';
import { CONFIG } from './game/config';
import { DIFFICULTY_BOTS, DT, Engine, MAP_SIZES, MODES, PLAYER_COUNTS, TICKS_PER_SAMPLE, botsForSeed, makeSeed, mapScale, resize, knockOutCause, knockOutNote, type GameEvent, type HumanSpec } from './game/engine';
import type { BotPreset } from './game/ai';
import { KeyHunt } from './game/keys';
import { POWERUPS } from './game/powerups';
import { quantize } from './game/prng';
import type { Entity, GameModeId, MapSize, PatternId, SaveDataV2 } from './game/types';
import { GhostPlayer, Recorder, decodeChallenge, encodeChallenge, isOldChallenge, toBase64Url, type GhostChallengeCode } from './ghosts/replay';
import { Controls } from './input/controls';
import { REWARDS, buyReward } from './meta/cabinet';
import { applyMatch, leagueFor, type MatchResult, type Rewards } from './meta/progression';
import { LABEL_MAX, allowed, apart, cleanFace, cleanName, ensureFaces, faceFor, randomFace, withPart, type FacePart } from './meta/faces';
import { rollover } from './meta/quests';
import { buy, checkUnlocks } from './meta/unlocks';
import { drawQr, encodeQr } from './net/qr';
import { Scanner } from './net/scanner';
import { GuestLink, HostLink, NET_VERSION, Peer, type Control, type Roster } from './net/webrtcQr';
import type { OutfitId } from './meta/outfits';
import { PALETTE, ROSTER, critter, drawCritter, type FxShape, type TrailStyle } from './render/creatures';
import { $, Hud, Toasts } from './render/hud';
import { Camera, Renderer, drawLook, type View } from './render/renderer';
import * as S from './render/screens';
import { getStore, loadSave, migrateSave, writeSave } from './storage/save';

type Kind = 'attract' | 'solo' | 'ghost' | '2p' | 'host' | 'guest';
const CONTINUES = 2, DUO_SECONDS = 180, NET_STEP = 1 / CONFIG.P2P_BROADCAST_HZ;
const OLD_GHOST = 'This ghost was made in an older version of YumYum, so it can’t be raced. Ask your friend for a new one.';
const OLD_PHONE = 'Your phones have different versions of YumYum. Open the game online on both, tap Update if it appears, then try again.';

/** One match and everything that lives only as long as it does. */
interface Session {
  kind: Kind; eng: Engine; me: number; mode: GameModeId; seed: number; players: number;
  cams: [Camera, Camera];
  rec: Recorder | null; endTick: number;
  keys: KeyHunt | null;      // only in matches from the main menu
  ghost: GhostPlayer | null; code: GhostChallengeCode | null;
  revived: boolean; deaths: number; bestLoop: number; bestPct: number; hadCrown: boolean; crownBoops: number;
  lastUp?: number;           // set when a Battle ended with this critter the last one standing
  linger: number;            // seconds of play left after the match is decided, or -1
  cause: string;             // what knocked the player out, for the end screen
  snip: { x: number; y: number } | null;   // where their ribbon was crossed, so the camera can show it
  finish: (() => void) | null;
  host: HostLink | null; guest: GuestLink | null; netTimer: number; lost: number;
}

export class App {
  private readonly r = new Renderer($<HTMLCanvasElement>('game'));
  private readonly ui = $('ui');
  private readonly hud = new Hud();
  private readonly toasts = new Toasts();
  private readonly sfx = new Sfx();
  private readonly input = new Controls($('game'));
  private readonly store = getStore();
  private save: SaveDataV2;
  private saveWarned = false;
  private s: Session;
  private screen = '';
  private paused = false;
  private acc = 0;
  private time = 0;
  private tipTime = 0;
  private lastSecond = 0;
  private mode: GameModeId = 'classic';
  private tab: S.BookTab = 'critters';
  private air: S.AirOptions = { mode: 'classic', flip: false, split: true, p2: 'cat' };
  /** A finished match whose rewards are shown but not yet banked, because "Keep going" is on offer. */
  private pending: MatchResult | null = null;
  private shareCode = '';
  private applyUpdate: (() => void) | null = null;
  /** Downloads the newest build and returns how to switch to it, or null if this is it. Rejects if it can't be fetched. */
  findUpdate: () => Promise<(() => void) | null> = async () => () => location.reload();
  private peer: Peer | null = null;
  private scanner: Scanner | null = null;
  private onCode: ((text: string) => boolean) | null = null;
  private friend = { creatureId: 'cat', name: '', face: '' };
  private editing: { who: 1 | 2; tab: S.FaceTab; back: string } = { who: 1, tab: 'character', back: 'menu' };

  constructor() {
    const l = loadSave(this.store);
    this.save = l.save;
    if (l.notice) this.toasts.add(l.notice);
    rollover(this.save, Date.now());
    checkUnlocks(this.save);
    // Keep a new face at once, or it would differ on the next visit.
    if (ensureFaces(this.save)) this.persist();
    this.applySettings();
    this.r.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.s = this.attract();
    this.go('menu');
    document.addEventListener('pointerdown', () => this.sfx.unlock(), { capture: true });
    document.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]');
      if (!b || b.disabled) return;
      this.sfx.unlock(); this.sfx.tap();
      this.act(b.dataset.act!, b.dataset.v ?? '');
    });
    // Saves the name as it is typed, but tidies the box only afterwards so typing is never interrupted.
    const named = (e: Event): void => {
      const el = e.target as HTMLInputElement;
      if (el.id !== 'name') return;
      const name = cleanName(el.value);
      this.save.profile[el.dataset.who === '2' ? 'name2' : 'name'] = name; this.persist();
      if (e.type === 'change') el.value = name;
    };
    document.addEventListener('input', named); document.addEventListener('change', named);
    document.addEventListener('keydown', (e) => {
      this.sfx.unlock();
      if (e.code === 'Escape' || (e.code === 'KeyP' && !(e.target instanceof HTMLTextAreaElement))) { if (this.screen === '') this.pause(); else if (this.screen === 'pause') this.act('resume', ''); }
    });
  }

  // ---- shell -------------------------------------------------------------

  offerUpdate(apply: () => void): void { this.applyUpdate = apply; if (this.screen === 'menu') this.go('menu'); }
  private async forceUpdate(): Promise<void> {
    const b = document.querySelector<HTMLButtonElement>('[data-act=force-update]');
    if (b) { b.disabled = true; b.textContent = 'Checking…'; }
    try {
      const apply = await this.findUpdate();
      if (!apply) this.toasts.add('You have the latest version.');
      // Anyone who has left Settings gets the menu banner instead, so it never lands mid-match.
      else if (this.screen === 'settings') { this.persist(); apply(); return; }
    } catch { this.toasts.add('Couldn’t get the update. Check your internet and try again.'); }
    if (b) { b.disabled = false; b.textContent = 'Force update'; }
  }
  resize(): void { this.r.resize(); }
  visibility(hidden: boolean): void {
    if (hidden) { this.input.reset(); this.sfx.sleep(); if (this.screen === '') this.pause(); this.persist(); } else this.acc = 0;
  }
  private persist(): void {
    if (writeSave(this.store, this.save) || this.saveWarned) return;
    this.saveWarned = true;
    this.toasts.add('This device is out of saving space. You can still play, but new progress may not be kept.');
  }
  private applySettings(): void {
    const t = this.save.settings;
    this.sfx.on = t.soundOn; this.sfx.ambient(t.ambientOn && t.soundOn);
    this.r.patternMode = t.patternMode; this.r.theme = this.save.selected.theme; this.input.mode = t.controlMode;
  }

  private show(name: string, html: string): void {
    this.scanner?.stop(); this.scanner = null;
    this.screen = name; this.ui.innerHTML = html;
    if (name === 'end') this.hud.dropTip();
    S.paintThumbs(this.ui, 0); S.paintPrizes(this.ui);
    document.getElementById('primary')?.focus({ preventScroll: true });
  }
  private refresh(): void {
    const at = this.ui.querySelector('.body')?.scrollTop ?? 0, side = this.ui.querySelector('.modes')?.scrollLeft ?? 0;
    const on = document.activeElement as HTMLElement | null, { act, v } = this.ui.contains(on) ? on!.dataset : ({} as DOMStringMap);
    this.go(this.screen);
    // The buttons were just rebuilt, so put a keyboard or screen reader user back where they were.
    const same = act ? [...this.ui.querySelectorAll<HTMLButtonElement>('[data-act]')].find((x) => !x.disabled && x.dataset.act === act && (x.dataset.v ?? '') === (v ?? '')) ?? this.ui.querySelector<HTMLElement>('.tabs [aria-pressed=true]') : null;
    same?.focus({ preventScroll: true });
    const b = this.ui.querySelector('.body'), m = this.ui.querySelector('.modes');
    if (b) b.scrollTop = at;
    if (m) m.scrollLeft = side;
  }

  private go(name: string): void {
    const { save } = this;
    if (name !== 'link' || this.peer) this.dropPeer();
    rollover(save, Date.now());
    switch (name) {
      case 'book': this.show(name, S.bookScreen(save, this.tab)); break;
      case 'quests': this.show(name, S.questScreen(save, Date.now())); break;
      case 'settings': this.show(name, S.settingsScreen(save)); break;
      case 'face': this.show(name, S.faceScreen(save, this.editing.tab, this.editing.who, this.editing.back)); break;
      case 'air': this.show(name, S.airScreen()); break;
      case 'duo': if (!save.unlocks.unlockedCreatures.includes(this.air.p2) || this.air.p2 === save.activeCreatureId) this.nextP2(); this.show(name, S.duoScreen(save, this.air)); break;
      case 'ghosts': this.show(name, S.ghostScreen(save)); break;
      case 'link': this.show(name, S.linkScreen(save, this.air)); break;
      default: if (!save.unlocks.modes.includes(this.mode)) this.mode = 'classic'; this.show('menu', S.menuScreen(save, this.mode, !!this.applyUpdate));
    }
  }

  private act(a: string, v: string): void {
    const { save } = this, t = save.settings;
    const set = (fn: () => void): void => { fn(); this.applySettings(); this.persist(); this.refresh(); };
    switch (a) {
      case 'go': this.go(v); break;
      case 'play': this.startSolo(); break;
      case 'mode': this.mode = v as GameModeId; this.refresh(); break;
      case 'critter': {
        const own = ROSTER.filter((c) => save.unlocks.unlockedCreatures.includes(c.id)), i = own.findIndex((c) => c.id === save.activeCreatureId);
        save.activeCreatureId = own[(i + Number(v) + own.length) % own.length].id;
        $('hero-name').textContent = critter(save.activeCreatureId).name; this.persist();
        break;
      }
      case 'edit-face': this.editing = { who: v === '2' ? 2 : 1, tab: 'character', back: this.screen }; this.go('face'); break;
      case 'face-tab': this.editing.tab = v as S.FaceTab; this.refresh(); break;
      case 'face': case 'face-random': {
        const key = this.editing.who === 2 ? 'face2' : 'face', [part, i] = v.split(':');
        set(() => { save.profile[key] = a === 'face' ? allowed(save, withPart(save.profile[key], part as FacePart, Number(i))) : randomFace(save); });
        break;
      }
      case 'tab': this.tab = v as S.BookTab; this.go('book'); break;
      case 'pick': set(() => { save.activeCreatureId = v; }); break;
      case 'buy': if (buy(save, 'critter', v)) { this.sfx.coin(); this.toasts.add(`${critter(v).name} joined your sticker book!`); set(() => { save.activeCreatureId = v; }); } break;
      case 'buy-theme': if (buy(save, 'theme', v)) { this.sfx.coin(); set(() => { save.selected.theme = v; }); } break;
      case 'buy-reward': if (buyReward(save, v)) { this.sfx.coin(); this.toasts.add(`${REWARDS.find((r) => r.id === v)!.name} is yours!`); set(() => {}); } break;
      case 'theme': set(() => { save.selected.theme = v; }); break;
      case 'style': { const i = v.indexOf(':'); set(() => { save.selected[v.slice(0, i) as 'skin'] = v.slice(i + 1); }); break; }
      case 'sound': set(() => { t.soundOn = !t.soundOn; }); break;
      case 'hum': set(() => { t.ambientOn = !t.ambientOn; }); break;
      case 'patterns': set(() => { t.patternMode = !t.patternMode; }); break;
      case 'control': set(() => { t.controlMode = v as 'joystick'; }); break;
      case 'map-size': set(() => { t.mapSize = v as MapSize; }); break;
      case 'players': set(() => { t.players = Number(v); }); break;
      case 'setup-next': set(() => {
        if (v === 'size') t.mapSize = MAP_SIZES[(MAP_SIZES.indexOf(t.mapSize) + 1) % MAP_SIZES.length];
        else t.players = PLAYER_COUNTS[(PLAYER_COUNTS.indexOf(t.players) + 1) % PLAYER_COUNTS.length];
      }); break;
      case 'difficulty': set(() => { t.difficulty = v as 'easy'; }); break;
      case 'backup-copy': this.copy($<HTMLTextAreaElement>('backup')); break;
      case 'backup-file': {
        const url = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' })), l = document.createElement('a');
        l.href = url; l.download = 'yumyum-backup.json'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
        break;
      }
      case 'backup-open': {
        const f = $<HTMLInputElement>('backup-in');
        f.onchange = () => { void f.files?.[0]?.text().then((x) => { $<HTMLTextAreaElement>('backup').value = x; this.toasts.add('File opened. Tap Restore to use it.'); }); };
        f.click();
        break;
      }
      case 'backup-load':
        try {
          const next = migrateSave(JSON.parse($<HTMLTextAreaElement>('backup').value));
          set(() => { this.save = next; rollover(next, Date.now()); checkUnlocks(next); ensureFaces(next); });
          this.toasts.add('Progress restored!');
        } catch { this.toasts.add('That isn’t a YumYum backup, so nothing was changed.'); }
        break;
      case 'update': this.applyUpdate?.(); break;
      case 'force-update': void this.forceUpdate(); break;

      case 'pause': this.pause(); break;
      case 'resume': this.resume(); break;
      case 'revive': this.revive(); break;
      case 'again': this.again(); break;
      case 'quit': this.quit(); break;
      case 'share': this.commit(); this.showShare(this.shareCode, false); break;

      case 'air-mode': this.air.mode = v as 'classic'; this.refresh(); break;
      case 'flip': this.air.flip = !this.air.flip; this.refresh(); break;
      case 'split': this.air.split = !this.air.split; this.refresh(); break;
      case 'p2': this.nextP2(); this.refresh(); break;
      case 'duo-start': this.startDuo(); break;

      case 'copy-code': this.copy($<HTMLTextAreaElement>('code')); break;
      case 'ghost-share': this.showShare(save.multiplayer.savedGhosts[Number(v)].bytes, true); break;
      case 'ghost-race': this.race(save.multiplayer.savedGhosts[Number(v)].bytes); break;
      case 'ghost-code': this.race($<HTMLTextAreaElement>('code').value); break;
      case 'ghost-scan': this.scan('Scan a ghost', 'Point the camera at the QR code. Hold it close and steady, because ghost codes are detailed.', 'ghosts', (x) => { if (isOldChallenge(x)) { this.error(OLD_GHOST); return true; } if (!decodeChallenge(x)) return false; this.race(x); return true; }); break;
      case 'ghost-save': {
        const g = decodeChallenge(this.shareCode);
        if (g) { const list = save.multiplayer.savedGhosts; list.unshift({ id: String(g.crc32), name: g.name, pct: g.pct, bytes: this.shareCode }); list.length = Math.min(8, list.length); this.persist(); this.toasts.add('Ghost saved!'); this.showShare(this.shareCode, true); }
        break;
      }
      case 'host': void this.hostMatch(); break;
      case 'join': this.joinMatch(); break;
      case 'host-scan': this.scan('Step 2: scan their code', 'Now point your camera at the code on your friend’s phone.', 'link', (x) => this.acceptAnswer(x)); break;
      case 'scan-paste': if (!this.onCode?.($<HTMLTextAreaElement>('code').value)) this.error('That code didn’t work. Make sure you copied all of it.'); break;
    }
  }

  private copy(el: HTMLTextAreaElement): void {
    const ok = (): void => this.toasts.add('Copied!'), manual = (): void => { el.focus(); el.select(); this.toasts.add('Press copy on the selected text.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(ok, manual); else manual();
  }
  private error(text: string): void {
    const el = document.getElementById('err');
    if (el) { el.textContent = text; el.hidden = false; } else this.toasts.add(text);
  }
  private nextP2(): void {
    const own = ROSTER.filter((c) => this.save.unlocks.unlockedCreatures.includes(c.id) && c.id !== this.save.activeCreatureId);
    this.air.p2 = own[(own.findIndex((c) => c.id === this.air.p2) + 1) % own.length].id;
  }

  // ---- starting matches ----------------------------------------------------

  /** `name` is used when the player hasn't chosen one. */
  private look(name?: string): HumanSpec {
    const c = critter(this.save.activeCreatureId), sel = this.save.selected, p = this.save.profile;
    return { name: p.name || (name ?? c.name), face: p.face, creatureId: c.id, color: sel.skin === 'auto' ? c.color : sel.skin, pattern: sel.pattern === 'auto' ? c.pattern : sel.pattern as PatternId };
  }
  private plain(id: string, not: string, name: string, face: string): HumanSpec {
    const c = critter(id), color = c.color !== not ? c.color : PALETTE[(PALETTE.indexOf(c.color as typeof PALETTE[number]) + 4) % 9];
    return { name, face, creatureId: c.id, color, pattern: c.pattern };
  }

  /** The parts of the player's look that only this device draws. */
  private styles(): { trail: TrailStyle; fx: FxShape; outfit?: OutfitId } {
    const c = critter(this.save.activeCreatureId), sel = this.save.selected;
    return { trail: sel.trail === 'auto' ? c.trail : sel.trail as TrailStyle, fx: sel.fx === 'auto' ? c.fx : sel.fx as FxShape, outfit: sel.outfit === 'none' ? undefined : sel.outfit as OutfitId };
  }

  private session(kind: Kind, eng: Engine, extra: Partial<Session> = {}): Session {
    this.r.clearFx(); this.acc = 0; this.paused = false; this.input.reset(); this.input.two = kind === '2p'; this.input.useOn = kind === 'solo' && eng.opts.mode === 'battle';
    this.r.styles.clear();
    if (kind !== 'attract') {
      this.r.styles.set(extra.me ?? 1, this.styles());
    }
    return {
      kind, eng, me: 1, mode: eng.opts.mode, seed: eng.opts.seed, players: 0, cams: [new Camera(), new Camera()], rec: null, endTick: 0, keys: null, ghost: null, code: null,
      revived: false, deaths: 0, bestLoop: 0, bestPct: 0, hadCrown: false, crownBoops: 0, linger: -1, cause: '', snip: null, finish: null, host: null, guest: null, netTimer: 0, lost: 0, ...extra,
    };
  }
  private attract(): Session {
    return this.session('attract', new Engine({ mode: 'classic', seed: Math.floor(Math.random() * 1e9), humans: [], bots: DIFFICULTY_BOTS.hard, limit: 0 }));
  }
  private begin(s: Session): void {
    this.sfx.hush();
    this.s = s;
    const tip = this.save.gamesPlayed < 2 && (s.kind === 'solo' || s.kind === 'ghost');
    this.tipTime = tip ? 7 : 0;
    this.show('', '');
    this.hud.show({ duo: s.kind === '2p', flip: this.air.flip, me: s.me, tip: tip ? `${matchMedia('(pointer: coarse)').matches ? 'Drag anywhere to steer.' : 'Steer with the mouse or arrow keys.'} Leave your turf, loop back home, and everything inside is yours. Don’t let anyone cross your ribbon! Ride the arena’s edge to speed up.` : undefined,
      onUse: this.input.useOn ? () => { this.input.pressUse(); if (s.eng.entity(s.me).held) this.sfx.tap(); } : undefined }, s.eng);
    (document.activeElement as HTMLElement | null)?.blur();
  }

  private startSolo(): void {
    this.commit();
    const seed = makeSeed(leagueFor(this.save.progression.trophies), Math.random()), { mapSize: size, players } = this.save.settings;
    const battle = this.mode === 'battle', n = battle ? CONFIG.BATTLE_PLAYERS : players;
    const eng = new Engine({ mode: this.mode, size, seed, humans: [this.look()], bots: botsForSeed(seed, this.mode, n, size), humanRespawn: battle });
    this.begin(this.session('solo', eng, { players: n, rec: new Recorder(), keys: battle ? null : new KeyHunt(eng, 1) }));
  }
  private race(text: string): void {
    if (isOldChallenge(text)) { this.error(OLD_GHOST); return; }
    const code = decodeChallenge(text);
    if (!code) { this.error('That isn’t a complete YumYum challenge code. Copy it again and try once more.'); return; }
    const eng = new Engine({ mode: code.mode, size: code.size, seed: code.seed, humans: [this.look()], bots: botsForSeed(code.seed, code.mode, code.players, code.size) });
    this.begin(this.session('ghost', eng, { code, players: code.players, ghost: new GhostPlayer(code), rec: new Recorder() }));
  }
  /** Bots for two people. Auto thins them out on smaller maps. */
  private airBots(): BotPreset[] {
    const { difficulty, mapSize, players } = this.save.settings, bots = DIFFICULTY_BOTS[difficulty];
    return resize(bots, players ? players - 2 : Math.round(bots.length * mapScale(this.air.mode, mapSize)));
  }
  private startDuo(): void {
    const size = this.save.settings.mapSize, a = this.look('Player 1'), { name2, face2 } = this.save.profile;
    const b = this.plain(this.air.p2, a.color, apart(name2 || 'Player 2', a.name), face2);
    const eng = new Engine({ mode: this.air.mode, seed: Math.floor(Math.random() * 1e9), humans: [a, b], size, bots: this.airBots(), humanRespawn: true, limit: this.air.mode === 'classic' ? DUO_SECONDS : undefined });
    this.begin(this.session('2p', eng));
  }

  // ---- two phones ----------------------------------------------------------

  private dropPeer(): void { this.peer?.close(); this.peer = null; }
  private newPeer(host: boolean): Peer {
    this.dropPeer();
    const p = this.peer = new Peer();
    p.onOpen = () => { if (!host) p.control(this.hello()); };
    p.onControl = (m) => { if (p === this.peer) this.control(m, host); };
    p.onData = (d) => { this.s.host?.receive(d, this.time); this.s.guest?.receive(d, this.time); };
    p.onState = (live) => { if (p === this.peer && !live && (this.s.kind === 'host' || this.s.kind === 'guest')) this.s.lost ||= 0.001; };
    return p;
  }
  private signal(title: string, text: string, code: string, next = ''): void {
    this.show('signal', S.signalScreen(title, text, next));
    $<HTMLTextAreaElement>('code').value = code;
    drawQr($<HTMLCanvasElement>('qr'), encodeQr(code, 'M'), 660);
  }
  private async hostMatch(): Promise<void> {
    if (!('RTCPeerConnection' in window)) { this.error('This browser can’t link two phones.'); return; }
    try {
      const p = this.newPeer(true), code = await p.offer();
      if (p === this.peer) this.signal('Step 1: show your code', 'On the other phone, choose <b>Join a match</b> and scan this.', code, 'host-scan');
    } catch (e) { this.dropPeer(); this.error((e as Error).message); }
  }
  private acceptAnswer(text: string): boolean {
    if (!this.peer || !text.trim().startsWith('YYA|')) return false;
    this.peer.accept(text).then(() => this.waiting(), (e: Error) => this.error(e.message));
    return true;
  }
  private waiting(): void {
    this.show('signal', S.sheet('Connecting…', '<p class="mid">Keep both phones close and on the same network.</p><p class="note" id="err" hidden></p>', 'link'));
    const p = this.peer;
    setTimeout(() => { if (this.peer === p && this.screen === 'signal') this.error('Still trying. If nothing happens, check that both phones are on the same Wi-Fi or hotspot, then go back and start again.'); }, 9000);
  }
  private joinMatch(): void {
    if (!('RTCPeerConnection' in window)) { this.error('This browser can’t link two phones.'); return; }
    this.scan('Scan their code', 'Point your camera at the code on the phone that started the match.', 'link', (x) => {
      if (!x.trim().startsWith('YYO|')) return false;
      const p = this.newPeer(false);
      p.answer(x).then((code) => { if (p === this.peer) this.signal('Show your code', 'Now the other phone taps <b>Next</b> and scans this. The match starts by itself.', code); },
        (e: Error) => { this.dropPeer(); this.error(e.message); });
      return true;
    });
  }
  private scan(title: string, text: string, back: string, found: (t: string) => boolean): void {
    this.onCode = found;
    this.show('scan', S.scanScreen(title, text, back));
    const sc = this.scanner = new Scanner();
    if (!navigator.mediaDevices?.getUserMedia) { this.error('The camera isn’t available here. Paste the code below instead.'); return; }
    sc.start($<HTMLVideoElement>('cam'), found).catch(() => { if (this.scanner === sc) this.error('The camera is off or not allowed. Paste the code below instead.'); });
  }

  private hello(): Control {
    const { activeCreatureId: creatureId, profile: { name, face } } = this.save;
    return { t: 'hello', v: NET_VERSION, creatureId, name, face };
  }
  private control(m: Control, host: boolean): void {
    if ((m.t === 'hello' || m.t === 'start') && m.v !== NET_VERSION) { this.go('link'); this.error(OLD_PHONE); return; }
    if (m.t === 'hello' && host) {
      const creatureId = ROSTER.some((c) => c.id === m.creatureId) ? m.creatureId : 'cat', name = cleanName(m.name) || critter(creatureId).name;
      this.friend = { creatureId, name, face: cleanFace(m.face) || faceFor(name) }; this.startHost();
    }
    if (m.t === 'start' && !host) this.startGuest(m.roster);
    if (m.t === 'over' && this.s.guest) this.endVersus(m.reason);
    if (m.t === 'pause' && this.s.kind !== 'attract') { this.paused = m.on; if (m.on) this.show('hold', S.pauseScreen('Your friend paused')); else if (this.screen === 'hold') this.show('', ''); }
  }
  private startHost(): void {
    const size = this.save.settings.mapSize, a = this.look(), f = this.friend, b = this.plain(f.creatureId, a.color, apart(f.name, a.name), f.face), seed = Math.floor(Math.random() * 1e9);
    const eng = new Engine({ mode: this.air.mode, seed, humans: [a, b], size, bots: this.airBots(), humanRespawn: true, limit: this.air.mode === 'classic' ? DUO_SECONDS : undefined });
    this.peer?.control({ t: 'start', v: NET_VERSION, roster: { mode: this.air.mode, size, seed, actors: eng.state.entities.map((e) => ({ name: e.name, face: e.face, creatureId: e.creatureId, color: e.color, pattern: e.pattern, human: e.isPlayer })) } });
    const host = new HostLink(eng);
    host.lastHeard = this.time;
    this.begin(this.session('host', eng, { host }));
  }
  private startGuest(r: Roster): void {
    const okColor = (c: string): string => (/^#[0-9a-f]{6}$/i.test(c) ? c : PALETTE[0]);
    const actors = r.actors.slice(0, 13).map((a) => ({ name: cleanName(a.name, LABEL_MAX) || critter(a.creatureId).name, face: cleanFace(a.face), creatureId: critter(a.creatureId).id, color: okColor(a.color), pattern: a.pattern }));
    if (!Object.hasOwn(MODES, r.mode) || !MAP_SIZES.includes(r.size) || actors.length < 2) return;
    const eng = new Engine({ mode: r.mode, size: r.size, seed: 1, humans: actors, bots: [], limit: r.mode === 'classic' ? DUO_SECONDS : undefined });
    // The host owns the arena: start blank and fill in from its snapshots.
    for (const e of eng.state.entities) { eng.grid.clear(e.id); e.alive = false; e.cellCount = 0; e.isPlayer = r.actors[e.id - 1].human === true; }
    eng.takeEvents();
    const guest = new GuestLink(eng, 2);
    guest.lastHeard = this.time;
    this.begin(this.session('guest', eng, { guest, me: 2 }));
  }

  private network(dt: number): void {
    const { s, peer } = this, link = s.host ?? s.guest;
    if (!link || !peer || s.finish || (this.paused && !s.lost)) { if (link) link.lastHeard = this.time; return; }
    if (this.time - link.lastHeard > 1.5) s.lost ||= 0.001; else if (s.lost && this.time - link.lastHeard < 0.3) { s.lost = 0; this.paused = false; this.show('', ''); }
    s.netTimer += dt;
    if (s.netTimer >= NET_STEP) {
      s.netTimer %= NET_STEP;
      if (s.host) peer.send(s.host.snapshot());
      if (s.guest) { const a = this.input.solo(this.meOnScreen()); peer.send(s.guest.input(a === null ? s.guest.heading : quantize(a))); }
    }
    if (!s.lost) return;
    if (!this.paused) { this.paused = true; this.show('hold', S.pauseScreen('Looking for your friend…')); }
    s.lost += dt;
    if (s.lost < CONFIG.P2P_DISCONNECT_GRACE_SEC) return;
    this.dropPeer(); this.paused = false; s.lost = 0;
    if (s.host) {
      s.eng.convertToBot(2, DIFFICULTY_BOTS[this.save.settings.difficulty][0]);
      s.host = null;
      this.show('', ''); this.toasts.add('Your friend dropped out, so a bot took over.');
    } else { s.guest = null; this.endVersus('The connection was lost'); }
  }

  // ---- the frame -----------------------------------------------------------

  frame(raw: number): void {
    const dt = Math.min(raw, CONFIG.MAX_DT_CLAMP_SEC), { s } = this;
    this.time += raw;
    this.network(raw);
    let slow = 1;
    if (!this.paused) {
      if (s.eng.state.phase === 'victory') slow = 0.3;
      this.acc += dt * slow;
      // The menu's backdrop match fast-forwards until there is some turf to look at.
      if (s.kind === 'attract' && s.eng.state.elapsedSec < 45) for (let i = 0; i < 14; i++) this.tick();
      while (this.acc >= DT) { this.acc -= DT; this.tick(); }
      if (s.linger >= 0) { s.linger -= dt; if (s.linger < 0) { this.paused = true; const f = s.finish; s.finish = null; f?.(); } }
      if (this.tipTime > 0 && (this.tipTime -= dt) <= 0) this.hud.dropTip();
    }
    const cur = this.s, views = this.views(cur, dt);
    this.motionSound(cur);
    this.r.names = cur.kind !== 'attract';
    this.r.draw(cur.eng, views, this.acc / DT, this.paused ? 0 : dt * slow, cur.ghost?.engine, cur.keys?.spot);
    if (cur.kind !== 'attract') {
      const g = cur.ghost, race = g && cur.code ? `${cur.code.name}’s ghost: ${g.finalPct.toFixed(1)}% · ${g.score()} points${g.done ? ' (finished)' : ''}` : undefined;
      const sticks = this.screen ? [] : cur.kind === '2p' ? [this.input.dual.sticks[1], this.input.dual.sticks[2]] : [this.input.stick];
      this.hud.update(cur.eng, dt, sticks, race, cur.keys);
    }
    const look = document.getElementById('look') as HTMLCanvasElement | null;
    if (look) drawLook(look.getContext('2d')!, look.width, look.height, { ...this.look(), ...this.styles() }, this.r.calm ? 0 : this.time);
    const hero = document.getElementById('hero') as HTMLCanvasElement | null;
    if (hero) {
      const c = hero.getContext('2d')!, l = this.look(), { outfit } = this.styles();
      c.clearRect(0, 0, 340, 340); c.save(); c.translate(170, 196 + Math.sin(this.time * 2.4) * 5);
      drawCritter(c, critter(l.creatureId), 100, { t: this.time * 0.6, turn: Math.sin(this.time * 1.3), blink: this.time % 3.4 < 0.11, squash: 0, flip: false, tint: l.color, outfit,
        // The league crown shows only when no outfit is chosen, or a top player would never see theirs here.
        crown: !outfit && ['crowned', 'legend'].includes(this.save.progression.league) });
      c.restore();
    }
  }

  private motionSound(s: Session): void {
    if (this.paused) { this.sfx.motion(); return; }
    const mine = s.kind === 'attract' ? [] : s.kind === '2p' ? s.eng.humans() : [s.eng.entity(s.me)], up = mine.filter((e) => e.alive);
    this.sfx.motion(up.filter((e) => e.trail.length > 0).length, Math.max(0, ...up.map((e) => e.boost)));
  }
  private meOnScreen(): { x: number; y: number } {
    const e = this.s.eng.entity(this.s.me);
    return this.r.toScreen({ rect: { x: 0, y: 0, w: this.r.w, h: this.r.h }, cam: this.s.cams[0] }, e.x, e.y);
  }

  private views(s: Session, dt: number): View[] {
    const { w, h } = this.r, full = { x: 0, y: 0, w, h }, [a, b] = s.cams;
    if (s.kind === 'attract') { a.overview(0, 60, Math.max(w, h) / 3500, dt); return [{ rect: full, cam: a }]; }
    if (s.kind !== '2p') {
      const e = s.eng.entity(s.me);
      if (e.alive) a.follow(e, e.angle, s.eng.pct(e.id), full, this.paused ? 0 : dt);
      // Out for good in Battle: watch the leader until the clock runs out.
      else if (s.eng.suddenDeath && s.linger < 0) { const top = s.eng.ranking()[0]; a.follow(top, top.angle, s.eng.pct(top.id), full, this.paused ? 0 : dt); }
      // A ribbon crossed off screen: glide over to show who did it.
      else if (s.snip) a.follow(s.snip, 0, s.eng.pct(e.id), full, this.paused ? 0 : dt);
      return [{ rect: full, cam: a }];
    }
    const [p, q] = s.eng.humans();
    if (this.air.split && p.alive && q.alive) {
      const d = Math.hypot(p.x - q.x, p.y - q.y), was = this.splitOn;
      this.splitOn = d > CONFIG.SPLIT_SCREEN_THRESHOLD_PX - (was ? 200 : 0);
      if (this.splitOn !== was) { a.snap(); b.snap(); }
    } else if (!this.air.split) this.splitOn = false;
    if (this.splitOn) {
      const tall = h > w, r1 = tall ? { x: 0, y: h / 2, w, h: h / 2 } : { x: 0, y: 0, w: w / 2, h }, r2 = tall ? { x: 0, y: 0, w, h: h / 2 } : { x: w / 2, y: 0, w: w / 2, h };
      if (p.alive) a.follow(p, p.angle, s.eng.pct(1), r1, dt);
      if (q.alive) b.follow(q, q.angle, s.eng.pct(2), r2, dt);
      return tall ? [{ rect: r2, cam: b }, { rect: r1, cam: a }] : [{ rect: r1, cam: a }, { rect: r2, cam: b }];
    }
    const f = p.alive ? p : q, g = q.alive ? q : p;
    a.frame(f, g, full, dt);
    return [{ rect: full, cam: a }];
  }
  private splitOn = false;

  private tick(): void {
    const { s } = this, { eng } = s;
    if (s.guest) { s.guest.step(DT); this.handle(eng.takeEvents()); return; }
    if (s.kind === 'solo' || s.kind === 'ghost') {
      if (s.rec && eng.tick % TICKS_PER_SAMPLE === 0) {
        const a = this.input.solo(this.meOnScreen());
        const byte = a === null ? eng.headingByte(1) : quantize(a);
        eng.steer(1, byte); s.rec.push(byte);
        if (this.input.takeUse()) eng.use(1);
      }
      s.ghost?.step();
    } else if (s.kind === '2p') {
      for (const slot of [1, 2] as const) { const a = this.input.player(slot); if (a !== null) eng.steer(slot, quantize(a)); }
    } else if (s.kind === 'host') {
      const a = this.input.solo(this.meOnScreen());
      if (a !== null) eng.steer(1, quantize(a));
      if (s.host && s.host.heading >= 0) eng.steer(2, s.host.heading);
    }
    eng.step();
    const events = eng.takeEvents();
    this.handle(events);
    const spot = s.keys?.spot, found = s.keys?.step(events);
    if (found === 'appeared') this.toasts.add('A key has appeared! Look for the gold diamond on the map.');
    if (found === 'won' && spot) { this.sfx.coin(); this.r.pop('Key!', spot.x, spot.y - 30, '#8A5F1C', 34); this.toasts.add('You won a key!'); }
    if (eng.limit && s.kind !== 'attract') {
      const left = Math.ceil(eng.limit - eng.state.elapsedSec);
      if (left !== this.lastSecond && left > 0) { if (left <= 5) this.sfx.tick(); else if (eng.finalLap && left < CONFIG.BATTLE_FINAL_LAP_SEC && left !== CONFIG.BATTLE_SUDDEN_DEATH_SEC) this.sfx.softTick(); }
      this.lastSecond = left;
    }
  }

  private handle(events: GameEvent[]): void {
    const { s, r } = this, { eng } = s, live = s.kind !== 'attract', mine = (id: number): boolean => live && (id === s.me || (s.kind === '2p' && id === 2));
    for (const ev of events) {
      if (ev.t === 'capture') {
        r.flashTurf(ev.id);
        if (!mine(ev.id)) continue;
        if (ev.id === s.me) s.bestLoop = Math.max(s.bestLoop, ev.gain);
        this.sfx.capture(ev.gain);
        r.pop(ev.gain >= 8 ? 'YUM YUM!' : ev.gain >= 2.5 ? 'Yummy!' : 'Yum!', ev.x, ev.y - 34, '#5A4660', ev.gain >= 8 ? 40 : 26);
      } else if (ev.t === 'kill') {
        const e = eng.entity(ev.id);
        r.burst(ev.x, ev.y, e.color, r.fxOf(e), 26);
        if (ev.land > 0) r.flashTurf(ev.by);
        if (ev.crown && ev.by === s.me && ev.id !== s.me) s.crownBoops++;
        const near = Math.hypot(ev.x - s.cams[0].x, ev.y - s.cams[0].y) < 700;
        const won = mine(ev.by) && ev.by !== ev.id;      // hitting your own ribbon earns nothing
        if (near) r.pop(won ? (ev.land >= 0.05 ? `Booped! +${ev.land.toFixed(1)}% land` : 'Booped! +250') : 'Poof!', ev.x, ev.y - 26, won ? '#C2417A' : '#5A4660', won ? 28 : 20);
        if (live && (mine(ev.id) || mine(ev.by) || near)) this.sfx.boop(mine(ev.id) ? 'me' : won ? 'win' : 'near');
        if (mine(ev.id)) {
          if (ev.id === s.me) { s.cause = knockOutCause(ev.how, ev.by > 0 && ev.by !== ev.id ? eng.entity(ev.by).name : ''); s.snip = ev.how === 'ribbon' && ev.at ? ev.at : null; }
          if (ev.how === 'ribbon' && ev.at) r.pop('Snip!', ev.at.x, ev.at.y - 30, '#C2417A', 30);
          r.bump(); this.knockedOut(ev.id, ev.pct, ev.crown);
        }
      } else if (ev.t === 'crown') { if (mine(ev.id)) { this.sfx.crown(); r.pop('Crown!', eng.entity(ev.id).x, eng.entity(ev.id).y - 50, '#B9811B', 26); } }
      else if (ev.t === 'boost') { if (live && mine(ev.id)) { this.sfx.boost(); r.pop('Edge boost!', eng.entity(ev.id).x, eng.entity(ev.id).y - 50, '#C2447C', 24); } }
      else if (ev.t === 'victory') {
        if (!live) { this.s = this.attract(); return; }
        const e = eng.entity(ev.id);
        this.sfx.victory(); r.confetti(e.x, e.y);
        this.decide(ev.id === s.me, CONFIG.VICTORY_SLOWMO_SEC);
      } else if (ev.t === 'timeup' && live) {
        s.lastUp = ev.last;
        if (ev.last) { const e = eng.entity(ev.last); r.confetti(e.x, e.y); }
        this.decide(false, ev.last === undefined ? 0.6 : 1.4);
      } else if (ev.t === 'pickup') { if (mine(ev.id)) { const e = eng.entity(ev.id); this.sfx.pickup(); r.pop(`${POWERUPS[ev.kind]}!`, e.x, e.y - 46, '#C2417A', 24); } }
      else if (ev.t === 'use') {
        const e = eng.entity(ev.id), me = mine(ev.id);
        r.burst(ev.x, ev.y, e.color, r.fxOf(e), 10, 0.7);
        if (me) this.hud.used();
        if (me || Math.hypot(ev.x - s.cams[0].x, ev.y - s.cams[0].y) < 500) this.sfx[ev.kind]();
      } else if (ev.t === 'jammed') { if (mine(ev.id) || mine(ev.by)) { const e = eng.entity(ev.id); r.pop(mine(ev.id) ? 'Stuck in jam!' : 'Jammed!', e.x, e.y - 46, '#C2417A', 24); if (mine(ev.id)) this.sfx.jam(); } }
      else if (ev.t === 'finalLap') { this.sfx.finalLap(); this.hud.banner('Final lap!', false); }
      else if (ev.t === 'suddenDeath') { this.sfx.suddenDeath(); this.hud.banner('No more comebacks!', true); }
    }
  }

  // ---- finishing -------------------------------------------------------------

  private stopRecording(): void {
    const { s } = this, rec = s.rec;
    if (!rec) return;
    s.endTick = s.eng.tick; s.rec = null;
    this.shareCode = '';
    if (rec.ok && !s.revived && s.mode !== 'battle' && (s.kind === 'solo' || s.kind === 'ghost')) {
      const me = s.eng.entity(1);
      this.shareCode = encodeChallenge({ seed: s.seed, mode: s.mode, size: s.eng.opts.size ?? 'large', players: s.players, name: me.name, face: me.face, creatureId: me.creatureId, pct: s.bestPct, kills: me.kills, durMs: s.endTick / 60 * 1000, bytes: toBase64Url(rec.bytes()) });
    }
  }

  private knockedOut(id: number, pct: number, crown: boolean): void {
    const { s } = this;
    if (id === s.me) s.bestPct = Math.max(s.bestPct, pct);
    if (s.kind === 'solo' || s.kind === 'ghost') {
      s.deaths++; s.hadCrown ||= crown;
      if (s.mode === 'battle') return;      // back in three seconds, or watching the end of Sudden Death
      this.stopRecording();
      // A little longer when the camera has to travel to where the ribbon was crossed.
      s.linger = s.snip ? 1.6 : 0.9;
      s.finish = () => this.endSolo(false, false);
    } else if (!s.guest && s.eng.humans().length > 1 && s.eng.humans().every((h) => !h.alive)) {
      s.linger = 0.9; s.finish = () => this.endVersus('Double boop!');
    }
  }
  /** The clock ran out, or someone claimed everything. */
  private decide(iCleared: boolean, linger: number): void {
    const { s } = this, { eng } = s;
    if (s.finish) return;
    s.linger = linger;
    if (s.kind === 'solo' || s.kind === 'ghost') {
      s.bestPct = Math.max(s.bestPct, eng.pct(1));
      s.hadCrown ||= eng.state.crownId === 1;
      this.stopRecording();
      const first = iCleared || ((eng.entity(1).alive || s.mode === 'battle') && eng.ranking()[0].id === 1);
      s.finish = () => this.endSolo(iCleared, first);
    } else s.finish = () => this.endVersus(eng.state.phase === 'victory' ? 'Full clear!' : 'Time’s up!');
  }

  private result(kind: MatchResult['kind'], clear100: boolean, won: boolean): MatchResult {
    const { s } = this, e = s.eng.entity(s.me);
    return {
      kind, mode: s.mode, size: s.eng.opts.size ?? 'large', pct: s.bestPct, kills: e.kills, score: s.eng.score(e, s.bestPct), clear100, deaths: s.deaths, won, hadCrown: s.hadCrown,
      crownSec: s.eng.crownSec[s.me], bestLoop: s.bestLoop, durSec: s.eng.state.elapsedSec, crownBoops: s.crownBoops, fullBoostSec: s.eng.fullBoostSec[s.me], keys: s.keys?.won ?? 0,
    };
  }
  /** Banks the pending result, once. */
  commit(): Rewards | null {
    if (!this.pending) { this.persist(); return null; }
    const r = applyMatch(this.save, this.pending, Date.now());
    this.pending = null;
    this.persist();
    this.toasts.add(...r.news);
    return r;
  }

  private endSolo(clear: boolean, won: boolean): void {
    const { s } = this, res = this.result(s.kind === 'ghost' ? 'ghost' : 'solo', clear, won);
    let title = clear ? 'You claimed it all!' : won ? 'First place!' : s.eng.state.phase === 'gameover' ? 'Time’s up!' : 'Booped!';
    const parts = [`${res.score.toLocaleString()} points`, `${res.kills} ${res.kills === 1 ? 'boop' : 'boops'}`];
    if (title === 'Booped!' && s.cause) parts.unshift(s.cause);
    let places: S.PlaceInfo[] | undefined;
    if (s.mode === 'battle') {
      const { eng } = s, order = eng.ranking();
      title = S.battleTitle(order.findIndex((e) => e.id === 1) + 1, clear, !!s.lastUp);
      parts.splice(1, 1);      // the table already counts boops
      if (won && !clear) this.sfx.victory();
      places = order.map((e) => { const out = eng.lastOut[e.id]; return { name: e.name, face: e.face, ring: e.color, pct: eng.pct(e.id), boops: e.kills, note: knockOutNote(out?.how, out?.by ? eng.entity(out.by).name : ''), me: e.id === 1 }; });
    }
    if (s.code) {
      const target = Math.round(s.code.pct * 100) + s.code.kills * CONFIG.KILL_SCORE_BONUS;
      res.ghostBeaten = res.score > target;
      title = res.ghostBeaten ? 'You beat the ghost!' : 'The ghost wins this time';
      parts.push(`ghost scored ${target.toLocaleString()}`);
      if (res.ghostBeaten) this.sfx.victory();
    } else if (res.pct > this.save.highScorePct && this.save.gamesPlayed) parts.push('new best!');
    this.pending = res;
    const left = s.kind === 'solo' && !places && s.eng.state.phase === 'playing' ? CONTINUES - s.deaths + 1 : 0;
    // While "Keep going" is open, show what stopping now would pay without banking it.
    const rewards = left > 0 ? applyMatch(structuredClone(this.save), res, Date.now()) : this.commit();
    this.show('end', S.endScreen({ title, pct: res.pct, score: res.score, sub: parts.join(' · '), rewards, keys: rewards?.lines.some((l) => l[0] === 'Spare keys') ? 0 : res.keys, keepGoing: left, share: !!this.shareCode, again: 'Play again', faces: [{ face: s.eng.entity(1).face, ring: s.eng.entity(1).color }], places }));
  }

  private endVersus(reason: string): void {
    const { s } = this, { eng } = s;
    if (this.screen === 'end') return;
    this.paused = true; s.finish = null; s.linger = -1;
    this.peer?.control({ t: 'over', reason });
    const [a, b] = [eng.entity(1), eng.entity(2)], [sa, sb] = [eng.score(a), eng.score(b)], me = eng.entity(s.me), draw = sa === sb, win: Entity = sa > sb ? a : b;
    s.bestPct = Math.max(s.bestPct, eng.pct(s.me));
    const duo = s.kind === '2p';
    if (duo) { this.save.multiplayer.local2pMatches++; if (!draw && win === a) this.save.multiplayer.local2pWins++; }
    this.pending = this.result(duo ? '2p' : 'p2p', eng.state.phase === 'victory' && me.cellCount === eng.grid.total, !draw && win === me);
    if (!draw) this.sfx.victory();
    const rewards = this.commit();
    const title = S.versusTitle(draw, duo, win === me, win.name);
    this.show('end', S.endScreen({ title, pct: s.bestPct, score: 0, sub: `${reason.replace(/[.!]$/, '')} · ${a.name} ${sa.toLocaleString()} · ${b.name} ${sb.toLocaleString()}`, rewards, keepGoing: 0, share: false, again: s.kind === 'guest' ? 'Ask for a rematch' : 'Rematch', faces: [a, b].map((e) => ({ face: e.face, ring: e.color, name: e.name })) }));
  }

  private revive(): void {
    const { s } = this;
    // Already banked, because the page was hidden meanwhile: a fresh match is the fair choice.
    if (!this.pending) { this.startSolo(); return; }
    this.pending = null; s.revived = true;
    s.linger = -1; s.finish = null; s.cause = ''; s.snip = null;
    s.eng.revive(1);
    this.input.reset(); s.cams[0].snap();
    // Steering still comes through the recorder's clock, but this run can no longer be shared.
    s.rec = new Recorder(); this.paused = false;
    this.show('', '');
  }
  private again(): void {
    const { s } = this;
    this.commit();
    if (s.kind === '2p') this.startDuo();
    else if (s.kind === 'ghost' && s.code) this.race(encodeChallenge(s.code));
    else if (s.kind === 'host' && this.peer) this.startHost();
    else if (s.kind === 'guest' && this.peer) this.peer.control(this.hello());
    else if (s.kind === 'host' || s.kind === 'guest') { this.leave(); this.go('link'); }
    else this.startSolo();
  }
  private showShare(code: string, saved: boolean): void {
    this.leave();
    this.shareCode = code;
    this.show('share', S.shareScreen(code, saved));
    try { drawQr($<HTMLCanvasElement>('qr'), encodeQr(code, code.length > 1200 ? 'L' : 'M'), 1000); } catch { $('qr').hidden = true; }
  }
  private pause(): void {
    if (this.s.kind === 'attract' || this.s.finish) return;
    this.paused = true; this.input.reset();
    this.peer?.control({ t: 'pause', on: true });
    this.show('pause', S.pauseScreen());
  }
  private resume(): void { this.input.takeUse(); this.paused = false; this.acc = 0; this.peer?.control({ t: 'pause', on: false }); this.show('', ''); }
  /** Back to the menu. Leaving mid-match banks what was earned, and counts as a knock-out. */
  private quit(): void {
    const { s } = this;
    if (this.screen === 'pause' && s.kind === 'solo') {
      s.bestPct = Math.max(s.bestPct, s.eng.pct(1)); s.hadCrown ||= s.eng.state.crownId === 1; s.deaths++;
      this.pending = { ...this.result('solo', false, false), quit: true };
    }
    this.commit();
    this.leave();
    this.go('menu');
  }
  private leave(): void {
    this.dropPeer(); this.hud.hide();
    if (this.s.kind !== 'attract') this.s = this.attract();
  }
}
