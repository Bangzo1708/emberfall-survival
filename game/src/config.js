// EMBERFALL — tuning and constants. One clear job: every number the game balances on.
export const TILE = 32;
export const WORLD_COLS = 48;
export const WORLD_ROWS = 32;
export const WORLD_W = WORLD_COLS * TILE;
export const WORLD_H = WORLD_ROWS * TILE;

export const VIEW_W = 1280;
export const VIEW_H = 800;

// A full day: 120 seconds. Day 0-60, dusk 60-75, night 75-115, dawn 115-120.
export const DAY_LENGTH = 120;
export const DUSK_START = 60;
export const NIGHT_START = 75;
export const DAWN_START = 115;

export const PLAYER = {
  radius: 14,
  speed: 150,
  maxHp: 100,
  maxHunger: 100,
  attackRange: 78,
  attackArc: 1.1,
  attackDamage: 50,
  attackCooldown: 0.38,
  gatherRange: 52,
  gatherTime: 0.55,
};

export const COSTS = {
  campfire: { wood: 2, stone: 1 },
  shelter: { wood: 4, fiber: 2 },
  spikes: { wood: 1, stone: 1 },
};

export const WRAITH = {
  radius: 15,
  speed: 58,
  maxHp: 100,
  touchDamage: 8,
  touchCooldown: 1.1,
  score: 5,
};

export const RATES = {
  hungerPerSecond: 100 / 300,
  starveHpPerSecond: 2.5,
  coldHpPerSecond: 3,
  shelterHealPerSecond: 2,
  fireWarmRadius: 260,
  fireLightRadius: 240,
  playerLightRadius: 120,
};

// How many of each node the island grows.
export const NODE_COUNTS = { palm: 26, rock: 16, berry: 14, clam: 12, tuft: 22 };

export const SCORE_PER_DAY = 25;

export const SEED_DEFAULT = 7;
