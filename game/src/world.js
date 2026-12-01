// EMBERFALL — the island, its state, and one fixed step of the rules.
// Owns: terrain, resource nodes, structures, the player, wraiths, day/night,
// hunger, cold, gathering, building, combat and scoring. Knows nothing about
// pixels or keys; render.js draws this state, input.js feeds it.
import {
  TILE, WORLD_COLS, WORLD_ROWS, WORLD_W, WORLD_H, DAY_LENGTH, DUSK_START,
  NIGHT_START, DAWN_START, PLAYER, COSTS, WRAITH, RATES, NODE_COUNTS,
  SCORE_PER_DAY,
} from './config.js';
import { makeRng, tileHash } from './random.js';

// Tile kinds.
export const T_WATER = 0;
export const T_SAND = 1;
export const T_GRASS = 2;

// Node kinds. A node is something you gather: palm -> wood, rock -> stone,
// berry bush -> berry, clam bed -> clam, grass tuft -> fiber.
export const N_PALM = 'palm';
export const N_ROCK = 'rock';
export const N_BERRY = 'berry';
export const N_CLAM = 'clam';
export const N_TUFT = 'tuft';

export const YIELDS = {
  [N_PALM]: { wood: 2 },
  [N_ROCK]: { stone: 2 },
  [N_BERRY]: { berry: 3 },
  [N_CLAM]: { clam: 2 },
  [N_TUFT]: { fiber: 2 },
};

// Structure kinds.
export const S_FIRE = 'campfire';
export const S_SHELTER = 'shelter';
export const S_SPIKES = 'spikes';

export const EVENT_NONE = 0;
export const EVENT_OVER = 1;
export const EVENT_DAY = 2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createWorld(seed) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(WORLD_COLS * WORLD_ROWS);
  // Island: radial falloff with wobble, so the shore is a natural blob.
  const cx = WORLD_COLS / 2;
  const cy = WORLD_ROWS / 2;
  for (let row = 0; row < WORLD_ROWS; row += 1) {
    for (let col = 0; col < WORLD_COLS; col += 1) {
      const dx = (col - cx) / (WORLD_COLS / 2);
      const dy = (row - cy) / (WORLD_ROWS / 2);
      const wobble = (tileHash(col * 3 + 11, row * 5 + 7) - 0.5) * 0.35;
      const d = Math.sqrt(dx * dx + dy * dy) + wobble;
      let tile = T_WATER;
      if (d < 0.86) tile = T_SAND;
      if (d < 0.68) tile = T_GRASS;
      tiles[row * WORLD_COLS + col] = tile;
    }
  }

  const nodes = [];
  const placeNodes = (kind, count, allowed) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 4000) {
      guard += 1;
      const col = rng.int(2, WORLD_COLS - 3);
      const row = rng.int(2, WORLD_ROWS - 3);
      const tile = tiles[row * WORLD_COLS + col];
      if (!allowed.includes(tile)) continue;
      const x = col * TILE + TILE / 2 + rng.range(-6, 6);
      const y = row * TILE + TILE / 2 + rng.range(-6, 6);
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 46)) continue;
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 70) continue;
      nodes.push({ kind, x, y, amount: kind === N_PALM ? 3 : kind === N_ROCK ? 3 : 2, max: 3, sway: rng.range(0, 6.28) });
      placed += 1;
    }
  };
  placeNodes(N_PALM, NODE_COUNTS.palm, [T_GRASS, T_SAND]);
  placeNodes(N_ROCK, NODE_COUNTS.rock, [T_GRASS, T_SAND]);
  placeNodes(N_BERRY, NODE_COUNTS.berry, [T_GRASS]);
  placeNodes(N_CLAM, NODE_COUNTS.clam, [T_SAND]);
  placeNodes(N_TUFT, NODE_COUNTS.tuft, [T_GRASS, T_SAND]);

  const state = {
    seed,
    time: 6, // seconds into day 1 (morning light)
    day: 1,
    elapsed: 0,
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2 + 40,
      fx: 0, fy: 1, // facing
      hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
      attackTimer: 0, swing: 0, gatherTimer: 0, gatherTarget: null,
      moving: false, hurtFlash: 0,
    },
    inventory: { wood: 0, stone: 0, berry: 2, clam: 0, fiber: 0 },
    structures: [],
    wraiths: [],
    pickups: [],
    messages: [],
    score: 0,
    wraithsBeaten: 0,
    gathered: 0,
    built: 0,
    raining: false,
    rainTimer: rng.range(40, 90),
    spawnTimer: 0,
    over: false,
    causeOfDeath: '',
  };
  return { tiles, nodes, state, rng };
}

export function tileAt(world, col, row) {
  if (col < 0 || row < 0 || col >= WORLD_COLS || row >= WORLD_ROWS) return T_WATER;
  return world.tiles[row * WORLD_COLS + col];
}

export function isNight(state) {
  const t = state.time % DAY_LENGTH;
  return t >= NIGHT_START && t < DAWN_START;
}

export function isDusk(state) {
  const t = state.time % DAY_LENGTH;
  return t >= DUSK_START && t < NIGHT_START;
}

export function daylight(state) {
  const t = state.time % DAY_LENGTH;
  if (t < DUSK_START) return 1;
  if (t < NIGHT_START) return 1 - (t - DUSK_START) / (NIGHT_START - DUSK_START);
  if (t < DAWN_START) return 0;
  return (t - DAWN_START) / (DAY_LENGTH - DAWN_START);
}

export function phaseName(state) {
  const t = state.time % DAY_LENGTH;
  if (t < DUSK_START) return 'Day';
  if (t < NIGHT_START) return 'Dusk';
  if (t < DAWN_START) return 'Night';
  return 'Dawn';
}

function say(world, text) {
  world.state.messages.push({ text, ttl: 4 });
  if (world.state.messages.length > 3) world.state.messages.shift();
}

function solidAt(world, x, y) {
  if (x < 12 || y < 12 || x > WORLD_W - 12 || y > WORLD_H - 12) return true;
  const tile = tileAt(world, Math.floor(x / TILE), Math.floor(y / TILE));
  if (tile === T_WATER) return true;
  for (const node of world.nodes) {
    if (node.amount <= 0) continue;
    if (node.kind === N_PALM || node.kind === N_ROCK) {
      if (Math.hypot(node.x - x, node.y - y) < 20) return true;
    }
  }
  for (const s of world.state.structures) {
    if (s.kind === S_SHELTER && Math.hypot(s.x - x, s.y - y) < 30) return true;
    if (s.kind === S_FIRE && Math.hypot(s.x - x, s.y - y) < 20) return true;
  }
  return false;
}

function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const node of world.nodes) {
    if (node.amount <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

function nearestWraith(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const w of world.state.wraiths) {
    const d = Math.hypot(w.x - x, w.y - y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function nearestFire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.state.structures) {
    if (s.kind !== S_FIRE) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best === null ? null : { fire: best, dist: bestD };
}

function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

function pay(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function tryBuild(world, kind) {
  const p = world.state.player;
  const cost = COSTS[kind];
  if (!cost) return false;
  if (!canAfford(world.state.inventory, cost)) {
    say(world, `Need ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for ${kind}`);
    return false;
  }
  // Try ahead first, then the sides and behind: the spot right in front is
  // often inside the palm you just chopped, and "no room" spam is no fun.
  const spots = [
    [p.fx, p.fy],
    [-p.fy, p.fx],
    [p.fy, -p.fx],
    [-p.fx, -p.fy],
  ];
  let px = 0;
  let py = 0;
  let placed = false;
  for (const [dx, dy] of spots) {
    const tx = p.x + dx * 46;
    const ty = p.y + dy * 46;
    if (kind === S_SPIKES || !solidAt(world, tx, ty)) {
      px = tx;
      py = ty;
      placed = true;
      break;
    }
  }
  if (!placed) {
    say(world, 'No room to build here');
    return false;
  }
  if (world.state.structures.some((s) => Math.hypot(s.x - px, s.y - py) < 40)) {
    say(world, 'Too close to another build');
    return false;
  }
  pay(world.state.inventory, cost);
  world.state.structures.push({ kind, x: px, y: py, hp: kind === S_FIRE ? 999 : 60, born: world.state.elapsed });
  world.state.built += 1;
  say(world, kind === S_FIRE ? 'Campfire built — its light keeps the cold off' : kind === S_SHELTER ? 'Shelter built — rest here to heal' : 'Spike trap set');
  return true;
}

function spawnWraith(world) {
  const rng = world.rng;
  // Wraiths crawl out of the water at a random shore point.
  for (let tries = 0; tries < 24; tries += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const r = rng.range(0.55, 0.8);
    const x = WORLD_W / 2 + Math.cos(angle) * (WORLD_W / 2) * r;
    const y = WORLD_H / 2 + Math.sin(angle) * (WORLD_H / 2) * r;
    const tile = tileAt(world, Math.floor(x / TILE), Math.floor(y / TILE));
    if (tile === T_WATER) continue;
    world.state.wraiths.push({
      x, y, hp: WRAITH.maxHp, touchTimer: 0, wobble: rng.range(0, 6.28),
      speed: WRAITH.speed * rng.range(0.85, 1.2), flash: 0,
    });
    return;
  }
}

/** One fixed step. `input` is {mx, my, gather, attack, build, eat, cook}. Returns event flags. */
export function stepWorld(world, dt, input) {
  const s = world.state;
  if (s.over) return EVENT_OVER;
  let events = EVENT_NONE;
  const p = s.player;
  s.elapsed += dt;
  const prevTime = s.time;
  s.time += dt;
  if (Math.floor(s.time / DAY_LENGTH) > Math.floor(prevTime / DAY_LENGTH)) {
    s.day += 1;
    s.score += SCORE_PER_DAY;
    events |= EVENT_DAY;
    say(world, `Day ${s.day} — you survived the night!`);
    // Nodes regrow at dawn.
    for (const node of world.nodes) node.amount = node.max;
  }

  // Weather: rain comes and goes; it is only looks and sound, never a tax.
  s.rainTimer -= dt;
  if (s.rainTimer <= 0) {
    s.raining = !s.raining;
    s.rainTimer = s.raining ? world.rng.range(18, 40) : world.rng.range(45, 100);
  }

  // --- movement ---
  const len = Math.hypot(input.mx, input.my);
  p.moving = len > 0.1;
  if (p.moving) {
    const nx = input.mx / (len || 1);
    const ny = input.my / (len || 1);
    p.fx = nx;
    p.fy = ny;
    const step = PLAYER.speed * dt;
    const tryX = p.x + nx * step;
    if (!solidAt(world, tryX, p.y)) p.x = tryX;
    const tryY = p.y + ny * step;
    if (!solidAt(world, p.x, tryY)) p.y = tryY;
    p.x = clamp(p.x, 16, WORLD_W - 16);
    p.y = clamp(p.y, 16, WORLD_H - 16);
  }

  // --- gathering (hold E near a node; a short channel, then the yield) ---
  const node = nearestNode(world, p.x, p.y, PLAYER.gatherRange);
  if (input.gather && node) {
    if (p.gatherTarget !== node) { p.gatherTarget = node; p.gatherTimer = 0; }
    p.gatherTimer += dt;
    if (p.gatherTimer >= PLAYER.gatherTime) {
      const gain = YIELDS[node.kind];
      for (const [k, v] of Object.entries(gain)) s.inventory[k] = (s.inventory[k] ?? 0) + v;
      node.amount -= 1;
      s.gathered += 1;
      p.gatherTimer = 0;
      p.gatherTarget = null;
    }
  } else {
    p.gatherTimer = 0;
    p.gatherTarget = null;
  }

  // --- building ---
  if (input.build) tryBuild(world, input.build);

  // --- eating: F eats a berry (+hunger). C near a fire cooks a clam (+hunger, more). ---
  if (input.eat && s.inventory.berry > 0 && p.hunger < PLAYER.maxHunger) {
    s.inventory.berry -= 1;
    p.hunger = clamp(p.hunger + 18, 0, PLAYER.maxHunger);
    say(world, 'Ate a berry (+hunger)');
  }
  if (input.cook) {
    const near = nearestFire(world, p.x, p.y);
    if (near && near.dist < 90 && s.inventory.clam > 0) {
      s.inventory.clam -= 1;
      s.inventory.berry = (s.inventory.berry ?? 0) + 0;
      p.hunger = clamp(p.hunger + 30, 0, PLAYER.maxHunger);
      say(world, 'Cooked a clam on the fire (+hunger)');
    } else if (near && near.dist < 90) {
      say(world, 'No clams to cook — gather them on the sand');
    }
  }

  // --- attack: Space (or click) swings the driftwood spear in facing direction ---
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.swing = Math.max(0, p.swing - dt * 2.2);
  if (input.attack && p.attackTimer <= 0) {
    p.attackTimer = PLAYER.attackCooldown;
    p.swing = 1;
    for (const w of world.state.wraiths) {
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER.attackRange + WRAITH.radius) continue;
      const ang = Math.atan2(dy, dx);
      const face = Math.atan2(p.fy, p.fx);
      let diff = Math.abs(ang - face);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < PLAYER.attackArc) {
        w.hp -= PLAYER.attackDamage;
        w.flash = 0.18;
      }
    }
  }

  // --- wraiths: spawn at night, hunt the player, hate firelight ---
  const night = isNight(s);
  if (night) {
    s.spawnTimer -= dt;
    const want = Math.min(2 + Math.floor(s.day / 2), 6);
    if (s.spawnTimer <= 0 && world.state.wraiths.length < want) {
      spawnWraith(world);
      s.spawnTimer = world.rng.range(4, 8);
    }
  } else if (world.state.wraiths.length > 0 && daylight(s) > 0.6) {
    // Dawn burns the wraiths away.
    for (const w of world.state.wraiths) w.hp -= 60 * dt;
  }
  for (let i = world.state.wraiths.length - 1; i >= 0; i -= 1) {
    const w = world.state.wraiths[i];
    w.flash = Math.max(0, w.flash - dt);
    w.touchTimer = Math.max(0, w.touchTimer - dt);
    if (w.hp <= 0) {
      world.state.wraiths.splice(i, 1);
      s.wraithsBeaten += 1;
      s.score += WRAITH.score;
      s.pickups.push({ kind: 'ember', x: w.x, y: w.y, ttl: 8 });
      continue;
    }
    // Drift toward the player, wobbling like smoke.
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(s.elapsed * 2 + w.wobble) * 0.5;
    const px = dx / d + -dy / d * wob * 0.4;
    const py = dy / d + dx / d * wob * 0.4;
    w.x += px * w.speed * dt;
    w.y += py * w.speed * dt;
    // Spikes hurt wraiths that step on them.
    for (const st of world.state.structures) {
      if (st.kind === S_SPIKES && Math.hypot(st.x - w.x, st.y - w.y) < 30) {
        w.hp -= 40 * dt;
        w.flash = 0.12;
      }
    }
    if (d < WRAITH.radius + PLAYER.radius + 4) {
      if (w.touchTimer <= 0) {
        p.hp -= WRAITH.touchDamage;
        p.hurtFlash = 0.35;
        w.touchTimer = WRAITH.touchCooldown;
        if (p.hp <= 0) {
          p.hp = 0;
          s.over = true;
          s.causeOfDeath = 'Taken by the tide wraiths';
          return EVENT_OVER;
        }
      }
    }
  }

  // --- pickups: embers left by beaten wraiths, worth a little hunger (warmth) ---
  for (let i = s.pickups.length - 1; i >= 0; i -= 1) {
    const pk = s.pickups[i];
    pk.ttl -= dt;
    if (pk.ttl <= 0) { s.pickups.splice(i, 1); continue; }
    if (Math.hypot(pk.x - p.x, pk.y - p.y) < 30) {
      s.pickups.splice(i, 1);
      p.hunger = clamp(p.hunger + 6, 0, PLAYER.maxHunger);
    }
  }

  // --- hunger, cold, shelter rest ---
  p.hunger = clamp(p.hunger - RATES.hungerPerSecond * dt, 0, PLAYER.maxHunger);
  if (p.hunger <= 0) {
    p.hp -= RATES.starveHpPerSecond * dt;
  }
  const nearFire = nearestFire(world, p.x, p.y);
  const nearShelter = world.state.structures.some(
    (st) => st.kind === S_SHELTER && Math.hypot(st.x - p.x, st.y - p.y) < 70,
  );
  const warm = (nearFire && nearFire.dist < RATES.fireWarmRadius) || nearShelter;
  if (night && !warm) {
    p.hp -= RATES.coldHpPerSecond * dt;
  } else if (nearShelter) {
    // Resting by your shelter mends you, day or night.
    p.hp = clamp(p.hp + RATES.shelterHealPerSecond * dt, 0, PLAYER.maxHp);
  }
  if (p.hp <= 0) {
    p.hp = 0;
    s.over = true;
    s.causeOfDeath = p.hunger <= 0 ? 'Starved on the island' : 'Froze in the dark';
    return EVENT_OVER;
  }
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);

  for (const m of s.messages) m.ttl -= dt;
  s.messages = s.messages.filter((m) => m.ttl > 0);
  return events;
}
