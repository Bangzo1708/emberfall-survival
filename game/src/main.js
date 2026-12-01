// EMBERFALL — the loop and the screens. Owns the animation frame, the title /
// play / game-over flow, and the ?shot= staging hook for screenshots. The rules
// live in world.js, the pictures in render.js.
import { VIEW_W, VIEW_H, SEED_DEFAULT } from './config.js';
import { createWorld, stepWorld, isNight, EVENT_OVER, EVENT_DAY } from './world.js';
import { drawGame, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? SEED_DEFAULT) || SEED_DEFAULT;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const input = createInput();
const audio = createAudio();

let world;
let screen;
let shotMode = false;

if (shotName) {
  // Screenshot staging: play the real rules forward, then hold the frame.
  const staged = stageShot(shotName, seed);
  world = staged.world;
  screen = staged.screen;
  shotMode = true;
  window.__emberfallShotReady = true;
  // Debug snapshot for the screenshot tool: proves the staged frame really
  // holds a built fire/shelter, stock, and a live threat.
  window.__emberfallDebug = {
    shot: shotName,
    day: world.state.day,
    time: Math.round(world.state.time % 120),
    hp: Math.round(world.state.player.hp),
    hunger: Math.round(world.state.player.hunger),
    inventory: world.state.inventory,
    structures: world.state.structures.map((s) => s.kind),
    wraiths: world.state.wraiths.length,
    score: world.state.score,
    over: world.state.over,
  };
} else {
  world = createWorld(seed);
  screen = SCREEN_TITLE;
}

let last = performance.now();
let acc = 0;
let wasNight = false;
let prevHp = world.state.player.hp;
let prevWraiths = 0;

function startGame() {
  world = createWorld(seed);
  screen = SCREEN_PLAY;
  wasNight = false;
  prevHp = world.state.player.hp;
  prevWraiths = 0;
  audio.unlock();
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (!shotMode) {
    if (screen === SCREEN_TITLE) {
      if (input.tapped('enter') || input.tapped(' ')) startGame();
    } else if (screen === SCREEN_PLAY) {
      if (input.tapped('p')) {
        screen = SCREEN_TITLE;
      } else {
        acc += dt;
        while (acc >= STEP) {
          acc -= STEP;
          const before = world.state.wraiths.length;
          const ev = stepWorld(world, STEP, input.read());
          if (ev & EVENT_OVER) screen = SCREEN_OVER;
          if (ev & EVENT_DAY) audio.dawn();
          if (world.state.wraiths.length < before) audio.wraithDie();
          if (isNight(world.state) && !wasNight) audio.nightfall();
          wasNight = isNight(world.state);
          if (world.state.player.hp < prevHp) audio.hurt();
          prevHp = world.state.player.hp;
          prevWraiths = world.state.wraiths.length;
          input.endFrame();
        }
      }
    } else if (screen === SCREEN_OVER) {
      if (input.tapped('r') || input.tapped('enter')) startGame();
    }
    // Click (or Space) on the title screen starts the game too.
    if (screen === SCREEN_TITLE && input.tapped(' ')) startGame();
  }

  drawGame(ctx, world, screen, t);
  requestAnimationFrame(frame);
}

canvas.addEventListener('mousedown', () => {
  if (screen === SCREEN_TITLE) startGame();
  audio.unlock();
});
window.addEventListener('keydown', () => audio.unlock(), { once: true });

requestAnimationFrame(frame);
