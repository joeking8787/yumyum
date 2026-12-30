import type { Boost } from './boost';
import type { FeatId } from '../meta/outfits';
import type { CharacterId } from '../meta/characters';

export type BotState = 'expand' | 'return' | 'cut' | 'evade' | 'wander';
export type LeagueId = 'paper' | 'slate' | 'bronze' | 'silver' | 'gold' | 'crowned' | 'legend';
export type MapSize = 'small' | 'medium' | 'large';
export type GameModeId = 'classic' | 'blitz' | 'giant' | 'shrink' | 'crown' | 'battle';
/** What a snack parcel holds, in Battle. */
export type PowerupId = 'bubble' | 'zoom' | 'jam';

/** The spec's eight patterns, plus the five extra ones its critter roster calls for. */
export type PatternId = 'none' | 'stripes' | 'dots' | 'hatch' | 'waves' | 'chevrons' | 'hex' | 'scales'
  | 'diagonal' | 'grid' | 'crosshatch' | 'feathers' | 'sparkle';

export interface Vec2 { x: number; y: number; }

export interface Entity extends Boost {
  id: number;            // 1..13 (0 = empty, 255 = wall)
  isPlayer: boolean;
  playerSlot?: 1 | 2;    // for Same-Device 2P
  name: string;
  face: string;          // see meta/faces.ts
  creatureId: string;
  color: string;
  pattern: PatternId;
  x: number; y: number;
  angle: number;         // radians
  turnRate: number;      // current rad/s for wiggle animation
  alive: boolean;
  trail: Vec2[];         // active ribbon points outside safe turf
  cellCount: number;     // running O(1) count on logical grid
  kills: number;
  shieldTimer: number;   // 1.2 s spawn grace
  blinkTimer: number;    // 2.8–5.5 s
  squashPhase: number;   // spring squash-and-stretch timer
  botState?: BotState;
  stateTimer?: number;
  // Battle only. Seconds count down to 0.
  held: PowerupId | null;
  bubbleSec: number; zoomSec: number; jamFrozenSec: number; jamSlowSec: number;
}

export interface GameState {
  phase: 'menu' | 'playing' | 'paused' | 'victory' | 'gameover';
  mode: GameModeId;
  elapsedSec: number;
  entities: Entity[];
  crownId: number | null;
  crownDebounceTimer: number;
  arenaRadius: number;
  totalPlayableCells: number;
}

export interface ProgressionState {
  ink: number;
  keys: number;                // spent in the Key Cabinet
  xp: number;
  level: number;
  trophies: number;
  league: LeagueId;
  totalCrownSec: number;
  wins100: number;
  zeroDeathWins: number;
  matchWins: number;           // any win; drives the Koala unlock (added to the spec's block)
}

export interface QuestProgress {
  id: string;
  target: number;
  value: number;
  claimed: boolean;
}

export interface DailyStreak {
  localDate: string;           // "YYYY-MM-DD"
  lastSeenEpochMs: number;     // clock-skew protection anchor
  currentDays: number;
  bestDays: number;
  firstMatchBonusClaimed: boolean;
  quests: QuestProgress[];
}

export interface UnlockLedger {
  unlockedCreatures: string[]; // Critter Sticker Book IDs
  skins: string[];
  patterns: string[];
  trails: string[];
  victoryFx: string[];
  outfits: string[];
  themes: string[];
  modes: string[];
  achievements: string[];
}

export interface SaveDataV2 {
  version: 2;
  highScorePct: number;
  highScorePoints: number;
  totalKills: number;
  gamesPlayed: number;
  bestTimeTo100Sec: number | null;                       // on a full-size map
  fastest: Record<Exclude<MapSize, 'large'>, number>;   // the same on smaller maps, or 0
  activeCreatureId: string;
  selected: {
    skin: string;
    pattern: string;
    trail: string;
    fx: string;
    outfit: string;            // 'none' or an owned outfit
    theme: string;
  };
  progression: ProgressionState;
  streak: DailyStreak;
  unlocks: UnlockLedger;
  feats: Record<FeatId, number>;
  /** Finished matches with each character as the player's picture. */
  plays: Record<CharacterId, number>;
  /** Blank names fall back to the critter's. The second pair is player 2 on this screen. */
  profile: { name: string; face: string; name2: string; face2: string; };
  multiplayer: {
    local2pWins: number;
    local2pMatches: number;
    ghostsBeaten: number;
    /** `bytes` holds the full challenge code, so seed and mode travel with the headings. */
    savedGhosts: Array<{ id: string; name: string; pct: number; bytes: string; }>;
  };
  settings: {
    soundOn: boolean;
    ambientOn: boolean;
    patternMode: boolean;
    controlMode: 'joystick' | 'drag';
    difficulty: 'easy' | 'normal' | 'hard';
    mapSize: MapSize;
    players: number;           // everyone on the map, or 0 to suit the map and league
  };
}
