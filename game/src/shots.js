// EMBERFALL — screenshot scenes. Each one plays the real rules forward from a
// fresh world for a fixed stretch, steered by a simple autopilot (gather what the
// next build needs, build the fire then the shelter, fight wraiths at night),
// so the frame is what real play looks like and the same seed always gives
// the same frame. ?shot=day|night|build|dawn&seed=7
import { DAY_LENGTH, PLAYER, COSTS } from './config.js';
import { createWorld, stepWorld, isNight, S_FIRE, S_SHELTER } from './world.js';
import { SCREEN_PLAY, SCREEN_OVER } from './render.js';

const STEP = 1 / 60;
const IDLE = { mx: 0, my: 0, gather: false, attack: false, build: null, eat: false, cook: false };

function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

function nearestNode(world, kinds) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.amount <= 0) continue;
    if (kinds && !kinds.includes(n.kind)) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearestWraith(world) {
  const p = world.state.player;
  let best = null;
  let bestD = Infinity;
  for (const w of world.state.wraiths) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

function hasStructure(world, kind) {
  return world.state.structures.some((s) => s.kind === kind);
}

/**
 * One autopilot decision. `cautious` hugs the campfire at night instead of
 * chasing wraiths across the island.
 */
function autopilot(world, cautious) {
  const s = world.state;
  const p = s.player;
  const input = { ...IDLE };
  const wraith = nearestWraith(world);
  const night = isNight(s);

  // Eat when hungry and berries are in hand.
  if (s.player.hunger < 55 && s.inventory.berry > 0) input.eat = true;
  // Cook clams when standing by the fire.
  const fire = s.structures.find((st) => st.kind === S_FIRE);
  if (fire && s.inventory.clam > 0 && Math.hypot(fire.x - p.x, fire.y - p.y) < 90) input.cook = true;

  // Build what the night needs, in order.
  if (!hasStructure(world, S_FIRE) && canAfford(s.inventory, COSTS.campfire)) {
    input.build = S_FIRE;
    return input;
  }
  if (!hasStructure(world, S_SHELTER) && canAfford(s.inventory, COSTS.shelter)) {
    input.build = S_SHELTER;
    return input;
  }

  // Fight: close on the nearest wraith, swing when in reach.
  if (wraith && (night || Math.hypot(wraith.x - p.x, wraith.y - p.y) < 220)) {
    const d = Math.hypot(wraith.x - p.x, wraith.y - p.y);
    if (!cautious || !night || !fire || d < 160) {
      if (d > PLAYER.attackRange * 0.8) {
        input.mx = (wraith.x - p.x) / d;
        input.my = (wraith.y - p.y) / d;
      }
      if (d < PLAYER.attackRange + 12) input.attack = true;
      return input;
    }
  }

  // At night with no wraith near, wait by the fire.
  if (night && fire) {
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d > 90) {
      input.mx = (fire.x - p.x) / d;
      input.my = (fire.y - p.y) / d;
    }
    return input;
  }

  // Gather: fire first (wood + stone), then shelter (wood + fiber), then food.
  let kinds = null;
  if (!hasStructure(world, S_FIRE)) kinds = ['palm', 'rock'];
  else if (!hasStructure(world, S_SHELTER)) kinds = ['palm', 'tuft', 'rock'];
  else kinds = ['berry', 'clam', 'palm', 'tuft', 'rock'];
  const node = nearestNode(world, kinds);
  if (!node) return input;
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d > PLAYER.gatherRange * 0.7) {
    input.mx = (node.x - p.x) / d;
    input.my = (node.y - p.y) / d;
  } else {
    input.gather = true;
  }
  return input;
}

function runSim(world, seconds, cautious) {
  const steps = Math.floor(seconds / STEP);
  let stuckTimer = 0;
  let lastX = world.state.player.x;
  let lastY = world.state.player.y;
  let sidestep = 0;
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over) break;
    const input = autopilot(world, cautious);
    // Stuck detection: if the player barely moved in the last second, sidestep.
    if (i % 60 === 0) {
      const moved = Math.hypot(world.state.player.x - lastX, world.state.player.y - lastY);
      lastX = world.state.player.x;
      lastY = world.state.player.y;
      if (moved < 12 && (input.mx !== 0 || input.my !== 0)) sidestep = 30;
    }
    if (sidestep > 0) {
      sidestep -= 1;
      const mx = input.mx;
      const my = input.my;
      input.mx = -my;
      input.my = mx;
      input.gather = false;
    }
    stepWorld(world, STEP, input);
  }
}

/**
 * Step the sim in small slices until a live wraith is in the frame's sweet
 * spot (close enough to read as a threat, far enough to still be alive), or
 * the time budget runs out. Wraiths walk toward the player, so one always
 * arrives; the autopilot would kill it a moment later, so stop the frame here.
 */
function waitForWraithNear(world, minD, maxD, maxSeconds, cautious) {
  const slices = Math.floor(maxSeconds / 0.25);
  for (let i = 0; i < slices; i += 1) {
    if (world.state.over) return;
    const w = nearestWraith(world);
    if (w) {
      const d = Math.hypot(w.x - world.state.player.x, w.y - world.state.player.y);
      if (d >= minD && d <= maxD) return;
    }
    for (let s = 0; s < 15; s += 1) {
      if (world.state.over) return;
      stepWorld(world, STEP, autopilot(world, cautious));
    }
  }
}

/**
 * Stage the named scene on a fresh world and return the screen to draw.
 * day: early night, fire lit, shelter up, a wraith closing in (the cover).
 * night: deep night, rain, wraiths at the fire.
 * build: morning, fire built, shelter going up, food in reach.
 * dawn: day 2 at dawn, the night survived, a wraith burning away.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name === 'night') {
    runSim(world, 88, true);
    waitForWraithNear(world, 150, 420, 14, true);
    world.state.raining = true;
  } else if (name === 'build') {
    runSim(world, 26, false);
  } else if (name === 'dawn') {
    runSim(world, 229, true);
    if (world.state.over) {
      // Second try on a kinder island (different seed, same staging rules).
      const retry = createWorld(seed + 1000);
      runSim(retry, 229, true);
      if (!retry.state.over) return { world: retry, screen: SCREEN_PLAY };
    }
  } else {
    // day (the cover): just into the night, everything built, threat on screen.
    // Cautious pilot, so the fight happens by the fire, not across the island.
    runSim(world, 72, true);
    waitForWraithNear(world, 150, 420, 16, true);
  }
  return { world, screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
}
