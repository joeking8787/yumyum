export const CONFIG = {
  // Arena Geometry
  ARENA_SHAPE: 'circle' as 'circle' | 'rounded-square',
  ARENA_RADIUS_CLASSIC: 1600,          // world px
  ARENA_RADIUS_BLITZ: 1200,            // world px
  ARENA_RADIUS_GIANT: 2200,            // world px
  ROUNDED_SQUARE_SIZE: 2800,           // optional alt mode width/height
  ROUNDED_SQUARE_CORNER_R: 320,        // corner radius px
  MAP_SCALE: { small: 0.5, medium: 0.75, large: 1 },   // of each mode's radius, except Giant Arena's
  GRID_SIZE_STANDARD: 256,             // 256×256 Uint8Array (12.5 px/cell in Classic)
  GRID_SIZE_GIANT: 320,                // 320×320 Uint8Array for Giant Arena
  GRID_CELL_EMPTY: 0,
  GRID_CELL_WALL: 255,

  // Entity Physics & Hitboxes
  SPEED_CLASSIC: 210,                  // px/s constant scalar speed
  SPEED_BLITZ: 275,                    // px/s
  TURN_RATE_CAP: 3.8,                  // rad/s (min turn radius ≈ 55 px at 210 px/s)
  HEAD_RADIUS: 12,                     // px collision hitbox radius
  VISUAL_RADIUS: 16,                   // px rendered creature radius
  SPAWN_BASE_RADIUS: 90,               // px disc assigned immediately on spawn
  SPAWN_SHIELD_SEC: 1.2,               // visual grace ring on spawn

  // Edge Boost
  BOOST_EDGE_PX: 70,                   // how close to the rim counts as riding it
  BOOST_DELAY_SEC: 0.4,                // unbroken riding before it starts to build
  BOOST_RAMP_SEC: 1.2,                 // empty to full
  BOOST_FADE_SEC: 2,                   // full to empty, away from the rim
  BOOST_GRACE_SEC: 0.5,                // a wobble this short is forgiven
  BOOST_MAX: 0.4,                      // extra speed at full boost

  // Keys
  KEY_FIRST_SEC: 20,
  KEY_FIRST_BLITZ_SEC: 10,
  KEY_NEXT_SEC: 45,                    // after the last one was won
  KEY_MAX: 3,                          // per match
  KEY_MAX_BLITZ: 1,
  KEY_MIN_DIST: 600,                   // px from the player, scaled with the map
  KEY_WALL_GAP: 60,
  INK_PER_SPARE_KEY: 25,               // once the cabinet is empty

  // Trail & Collision
  TRAIL_SAMPLE_SPACING: 6,             // min px between trail vertices
  TRAIL_COLLISION_THICKNESS: 10,       // px line-hit width
  SELF_HIT_IGNORE_SAMPLES: 18,         // ignore last ~108 px behind head
  HEAD_ON_DISTANCE: 22,                // px distance triggering tie-breaker
  TINY_ISLAND_ABSORB_CELLS: 4,         // auto-fill ≤4-cell holes surrounded by 1 owner

  // Scoring & Crown
  LAND_SHARE: 0.5,                     // of a knocked-out critter's turf that the winner keeps
  KILL_SCORE_BONUS: 250,               // score = Math.round(pct * 100) + kills * 250
  CROWN_SWAP_DEBOUNCE_SEC: 0.5,        // prevent flicker on tight % ties
  VICTORY_PCT: 100.0,
  VICTORY_SLOWMO_SEC: 1.5,

  // Controls & Camera
  TOUCH_DEADZONE_PX: 14,               // floating virtual joystick deadzone
  MOUSE_DEADZONE_PX: 24,               // cursor follow deadzone around screen center
  CAMERA_LERP: 0.12,                   // spring-damper follow smoothing
  CAMERA_LOOKAHEAD_PX: 35,             // subtle forward offset
  ZOOM_MAX: 1.0,                       // at ≤ 5% territory
  ZOOM_MIN_SOLO: 0.58,                 // at ≥ 60% territory
  ZOOM_MIN_2P: 0.42,                   // shared bounding-box cap in 2P mode
  SPLIT_SCREEN_THRESHOLD_PX: 1100,     // optional 2P split-screen trigger
  MINIMAP_SIZE_PX: 112,                // circular minimap diameter

  // Bots & Fairness
  BOT_COUNT_EASY: 6,
  BOT_COUNT_NORMAL: 9,
  BOT_COUNT_HARD: 12,
  MIN_BOT_SPAWN_DIST_FROM_PLAYER: 480, // px anti-frustration rule
  MAX_CONCURRENT_PLAYER_HUNTERS: 2,    // cap simultaneous CUT-state bots targeting player
  BOT_EVADE_RADIUS: 180,               // px
  BOT_RETURN_THREAT_RADIUS: 260,       // px
  BOT_CUT_SEARCH_RADIUS: 320,          // px

  // Mode Modifiers
  SHRINK_DELAY_SEC: 30,
  SHRINK_RATE_PX_PER_SEC: 12,

  // Battle
  BATTLE_LIMIT_SEC: 90,
  BATTLE_PLAYERS: 4,
  BATTLE_FINAL_LAP_SEC: 30,            // on the clock when it starts
  BATTLE_SUDDEN_DEATH_SEC: 15,
  BATTLE_RESPAWN_SEC: 3,
  BATTLE_PARCEL_FIRST_SEC: 8,
  BATTLE_PARCEL_GAP_MIN_SEC: 6,
  BATTLE_PARCEL_GAP_MAX_SEC: 10,
  BATTLE_PARCEL_MAX: 3,                // on the map at once
  BATTLE_PARCEL_WALL_CELLS: 3,
  BATTLE_PARCEL_CRITTER_GAP_PX: 120,
  BATTLE_FINAL_LAP_GAP_PX: 260,        // from the leader, scaled with the map
  BATTLE_PICKUP_PX: 28,
  BATTLE_BUBBLE_SEC: 3,
  BATTLE_ZOOM_SEC: 3.5,
  BATTLE_ZOOM_SPEED: 1.45,
  BATTLE_SPEED_CAP: 1.8,               // with edge boost on top
  BATTLE_JAM_BLOBS: 3,
  BATTLE_JAM_SIZE_PX: 32,              // across
  BATTLE_JAM_GAP_PX: 40,
  BATTLE_JAM_SEC: 8,
  BATTLE_JAM_FREEZE_SEC: 0.5,
  BATTLE_JAM_SLOW_SEC: 1.5,
  BATTLE_JAM_SPEED: 0.7,
  BATTLE_BOT_PARCEL_PX: 300,           // how far bots go for a parcel
  BATTLE_BOT_SHORT_RIBBON_PX: 120,     // and the longest ribbon they set off with
  BATTLE_BOT_BUBBLE_PX: 150,
  BATTLE_BOT_JAM_PX: 250,
  BATTLE_BOT_WAIT_MIN_SEC: 0.5,        // easy bots only
  BATTLE_BOT_WAIT_MAX_SEC: 1.5,

  // Progression & Caps
  MAP_PAY: { small: 0.6, medium: 0.8, large: 1 },      // turf and clear rewards, because smaller maps fill faster
  INK_PER_PCT: 1.5,
  INK_PER_KILL: 15,
  INK_100_CLEAR_BONUS: 120,
  INK_DAILY_FIRST_MATCH: 50,
  INK_GHOST_WIN_BONUS: 40,
  INK_MULTIPLAYER_MATCH_CAP: 100,      // prevents farming Ink in local 2P/P2P
  MAX_DT_CLAMP_SEC: 0.05,              // delta-time clamp on tab switch
  MAX_DPR: 2,                          // GPU memory safety cap
  CLOCK_SKEW_TOLERANCE_MS: 300_000,    // 5 minutes backward jump tolerance

  // Replay & Networking
  REPLAY_SAMPLE_HZ: 10,                // 1 byte per sample → ~1.2 KB for 2-min run
  REPLAY_MAX_DECODED_BYTES: 4096,      // hard validation cap
  P2P_BROADCAST_HZ: 25,                // 20–30 Hz binary state deltas
  P2P_DISCONNECT_GRACE_SEC: 3.0,       // pause before AI bot takes over dropped peer
} as const;
