// EMBERFALL — everything the eye sees. Draws the island, its creatures and the
// HUD from world state onto one canvas. No game rules live here; render.js only
// turns state into pictures (and the day/night light).
import {
  TILE, WORLD_COLS, WORLD_ROWS, WORLD_W, WORLD_H, VIEW_W, VIEW_H,
  PLAYER, RATES,
} from './config.js';
import {
  T_WATER, T_SAND, T_GRASS, N_PALM, N_ROCK, N_BERRY, N_CLAM, N_TUFT,
  S_FIRE, S_SHELTER, S_SPIKES, isNight, daylight, phaseName,
} from './world.js';
import { tileHash } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPalm(ctx, x, y, sway, bare) {
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + sway * 4, y - 22, x + sway * 8, y - 40);
  ctx.stroke();
  if (bare) return;
  const topX = x + sway * 8;
  const topY = y - 40;
  ctx.strokeStyle = '#2f9e4f';
  ctx.lineWidth = 5;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + sway * 0.12;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * 16, topY + Math.sin(a) * 10 - 8,
      topX + Math.cos(a) * 30, topY + Math.sin(a) * 16 + 6,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.arc(topX, topY + 2, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, x, y, bare) {
  ctx.fillStyle = bare ? '#8d8d94' : '#9a9aa2';
  ctx.beginPath();
  ctx.ellipse(x, y, 18, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b9b9c0';
  ctx.beginPath();
  ctx.ellipse(x - 5, y - 5, 9, 6, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBerryBush(ctx, x, y, bare) {
  ctx.fillStyle = '#2e7d46';
  ctx.beginPath();
  ctx.arc(x - 9, y + 2, 11, 0, Math.PI * 2);
  ctx.arc(x + 9, y + 2, 11, 0, Math.PI * 2);
  ctx.arc(x, y - 7, 12, 0, Math.PI * 2);
  ctx.fill();
  if (bare) return;
  ctx.fillStyle = '#e5484d';
  for (const [bx, by] of [[-8, -2], [6, -8], [10, 4], [-2, 6]]) {
    ctx.beginPath();
    ctx.arc(x + bx, y + by, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClam(ctx, x, y, bare) {
  if (bare) {
    ctx.strokeStyle = '#c9b8a3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 6, 0.3, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#e8d9c0';
  ctx.beginPath();
  ctx.ellipse(x, y, 11, 8, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b89b7d';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + i * 3, y - 7);
    ctx.lineTo(x + i * 3.4, y + 7);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4ead6';
  ctx.beginPath();
  ctx.ellipse(x + 2, y - 2, 5, 3.4, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawTuft(ctx, x, y, bare) {
  ctx.strokeStyle = bare ? '#7a9e5a' : '#4d8f3a';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const [dx, dy, lean] of [[-7, 0, -4], [0, -2, 0], [7, 0, 4], [-3, 2, -2], [4, 2, 2]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 6);
    ctx.quadraticCurveTo(x + dx + lean, y - 4, x + dx + lean * 1.6, y - 12);
    ctx.stroke();
  }
}

function drawCampfire(ctx, x, y, t) {
  ctx.fillStyle = '#7d7d84';
  ctx.beginPath();
  ctx.ellipse(x - 10, y + 6, 9, 6, -0.3, 0, Math.PI * 2);
  ctx.ellipse(x + 10, y + 6, 9, 6, 0.3, 0, Math.PI * 2);
  ctx.ellipse(x, y + 8, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 2);
  ctx.lineTo(x + 12, y + 8);
  ctx.moveTo(x + 12, y + 2);
  ctx.lineTo(x - 12, y + 8);
  ctx.stroke();
  const fl = 1 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.07;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * fl);
  ctx.quadraticCurveTo(x + 11, y - 6, x, y + 4);
  ctx.quadraticCurveTo(x - 11, y - 6, x, y - 26 * fl);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 * fl);
  ctx.quadraticCurveTo(x + 7, y - 2, x, y + 4);
  ctx.quadraticCurveTo(x - 7, y - 2, x, y - 16 * fl);
  ctx.fill();
}

function drawShelter(ctx, x, y) {
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - 26, y + 10, 52, 6);
  ctx.fillStyle = '#c98f4e';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 12);
  ctx.lineTo(x, y - 26);
  ctx.lineTo(x + 26, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a86f3a';
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 12);
  ctx.lineTo(x, y - 26);
  ctx.lineTo(x + 4, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 12);
  ctx.lineTo(x, y - 8);
  ctx.lineTo(x + 9, y + 12);
  ctx.closePath();
  ctx.fill();
}

function drawSpikes(ctx, x, y) {
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8c9a8';
  for (const [dx, dy] of [[-12, 0], [0, -4], [12, 0], [-6, 4], [6, 4]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx - 5, y + dy + 6);
    ctx.lineTo(x + dx, y + dy - 10);
    ctx.lineTo(x + dx + 5, y + dy + 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWraith(ctx, w, t) {
  const bob = Math.sin(t * 3 + w.wobble) * 4;
  const alpha = 0.82 + Math.sin(t * 5 + w.wobble) * 0.1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(w.x, w.y + bob, 2, w.x, w.y + bob, 34);
  grad.addColorStop(0, w.flash > 0 ? 'rgba(255,220,120,0.9)' : 'rgba(120,200,255,0.55)');
  grad.addColorStop(1, 'rgba(70,120,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(w.x, w.y + bob, 34, 0, Math.PI * 2);
  ctx.fill();
  // Wisp body: a torn cloak of cold light.
  ctx.fillStyle = w.flash > 0 ? '#ffe9a8' : '#9fd4ff';
  ctx.beginPath();
  ctx.moveTo(w.x, w.y - 20 + bob);
  ctx.quadraticCurveTo(w.x + 14, w.y - 8 + bob, w.x + 10, w.y + 8 + bob);
  ctx.lineTo(w.x + 4, w.y + 18 + bob);
  ctx.lineTo(w.x, w.y + 10 + bob);
  ctx.lineTo(w.x - 4, w.y + 18 + bob);
  ctx.lineTo(w.x - 10, w.y + 8 + bob);
  ctx.quadraticCurveTo(w.x - 14, w.y - 8 + bob, w.x, w.y - 20 + bob);
  ctx.fill();
  // Two hollow eyes.
  ctx.fillStyle = '#0b1e3a';
  ctx.beginPath();
  ctx.arc(w.x - 5, w.y - 8 + bob, 2.6, 0, Math.PI * 2);
  ctx.arc(w.x + 5, w.y - 8 + bob, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2) * 1;
  const x = p.x;
  const y = p.y + bob * 0.4;
  ctx.save();
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, p.y + 15, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: sea-green tunic.
  ctx.fillStyle = '#2e8b6a';
  ctx.beginPath();
  ctx.arc(x, y + 2, 12, 0, Math.PI * 2);
  ctx.fill();
  // Belt.
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(x - 12, y + 1, 24, 4);
  // Head + straw hat.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(x, y - 13, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c85a';
  ctx.beginPath();
  ctx.ellipse(x, y - 17, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9b23c';
  ctx.beginPath();
  ctx.arc(x, y - 19, 7, Math.PI, 0);
  ctx.fill();
  // Eyes look where you face.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(x + p.fx * 3 - 3, y - 13 + p.fy * 2, 1.6, 0, Math.PI * 2);
  ctx.arc(x + p.fx * 3 + 3, y - 13 + p.fy * 2, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // Driftwood spear in hand, swung with the attack.
  const swing = p.swing > 0 ? Math.sin(p.swing * Math.PI) * 1.1 : 0;
  const baseAng = Math.atan2(p.fy, p.fx);
  const ang = baseAng - 0.7 + swing;
  const hx = x + Math.cos(baseAng) * 12;
  const hy = y + 2 + Math.sin(baseAng) * 12;
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - Math.cos(ang) * 16, hy - Math.sin(ang) * 16);
  ctx.lineTo(hx + Math.cos(ang) * 26, hy + Math.sin(ang) * 26);
  ctx.stroke();
  ctx.fillStyle = '#cfd6dd';
  ctx.beginPath();
  ctx.moveTo(hx + Math.cos(ang) * 34, hy + Math.sin(ang) * 34);
  ctx.lineTo(hx + Math.cos(ang + 0.5) * 24, hy + Math.sin(ang + 0.5) * 24);
  ctx.lineTo(hx + Math.cos(ang - 0.5) * 24, hy + Math.sin(ang - 0.5) * 24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTile(ctx, col, row, kind, t) {
  const x = col * TILE;
  const y = row * TILE;
  const j = tileHash(col, row);
  if (kind === T_WATER) {
    ctx.fillStyle = '#256f9e';
    ctx.fillRect(x, y, TILE, TILE);
    if (j > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, y, TILE, TILE);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    const w = Math.sin(t * 1.4 + col * 1.3 + row * 0.7) * 3;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 12 + w);
    ctx.quadraticCurveTo(x + 16, y + 8 + w, x + 27, y + 12 + w);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 24 - w);
    ctx.quadraticCurveTo(x + 16, y + 20 - w, x + 27, y + 24 - w);
    ctx.stroke();
    return;
  }
  if (kind === T_SAND) {
    ctx.fillStyle = j > 0.5 ? '#e6cf9a' : '#e2ca93';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(120,90,40,0.22)';
    ctx.beginPath();
    ctx.arc(x + 8 + j * 14, y + 9 + j * 12, 1.6, 0, Math.PI * 2);
    ctx.arc(x + 20 - j * 8, y + 22 - j * 6, 1.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = j > 0.66 ? '#57a347' : j > 0.33 ? '#55a145' : '#539f44';
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = 'rgba(0,60,0,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 6 + j * 18, y + 20);
  ctx.lineTo(x + 8 + j * 18, y + 12);
  ctx.moveTo(x + 18 + j * 8, y + 24);
  ctx.lineTo(x + 20 + j * 8, y + 16);
  ctx.stroke();
}

// Small icons drawn with canvas paths, never emoji: headless browsers often
// have no emoji font, and a tofu box in the HUD reads as a broken game.
function drawHeartIcon(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.2, y, x - s * 0.6, y - s, x, y - s * 0.25);
  ctx.bezierCurveTo(x + s * 0.6, y - s, x + s * 1.2, y, x, y + s * 0.9);
  ctx.fill();
}

function drawDrumstickIcon(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.7, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4ead6';
  ctx.beginPath();
  ctx.arc(x + s * 0.9, y - s * 0.7, s * 0.32, 0, Math.PI * 2);
  ctx.arc(x + s * 0.9, y + s * 0.1, s * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4ead6';
  ctx.lineWidth = s * 0.4;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.4, y - s * 0.2);
  ctx.lineTo(x + s * 0.9, y - s * 0.4);
  ctx.stroke();
}

function drawMiniGhost(ctx, x, y, s) {
  ctx.fillStyle = '#9fd4ff';
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.quadraticCurveTo(x + s, y - s, x + s * 0.8, y);
  ctx.lineTo(x + s * 0.4, y + s * 0.8);
  ctx.lineTo(x, y + s * 0.3);
  ctx.lineTo(x - s * 0.4, y + s * 0.8);
  ctx.lineTo(x - s * 0.8, y);
  ctx.quadraticCurveTo(x - s, y - s, x, y - s);
  ctx.fill();
  ctx.fillStyle = '#0b1e3a';
  ctx.beginPath();
  ctx.arc(x - s * 0.35, y - s * 0.25, s * 0.14, 0, Math.PI * 2);
  ctx.arc(x + s * 0.35, y - s * 0.25, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

function drawInvIcon(ctx, key, x, y) {
  if (key === 'wood') {
    ctx.fillStyle = '#8a5a33';
    roundRect(ctx, x - 11, y - 6, 22, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#c98f4e';
    ctx.beginPath();
    ctx.arc(x + 11, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x + 11, y, 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'stone') {
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.ellipse(x, y, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9b9c0';
    ctx.beginPath();
    ctx.ellipse(x - 3, y - 3, 5, 3.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'berry') {
    ctx.fillStyle = '#e5484d';
    for (const [bx, by] of [[-6, 2], [5, -3], [6, 5], [0, -6]]) {
      ctx.beginPath();
      ctx.arc(x + bx, y + by, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2e7d46';
    ctx.beginPath();
    ctx.ellipse(x - 2, y - 9, 5, 2.4, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'clam') {
    ctx.fillStyle = '#e8d9c0';
    ctx.beginPath();
    ctx.ellipse(x, y, 11, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b89b7d';
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 3, y - 7);
      ctx.lineTo(x + i * 3.4, y + 7);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#7ed957';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const [dx, lean] of [[-7, -4], [0, 0], [7, 4]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y + 8);
      ctx.quadraticCurveTo(x + dx + lean, y - 2, x + dx + lean * 1.6, y - 9);
      ctx.stroke();
    }
  }
}

function drawHud(ctx, world, screen) {
  const s = world.state;
  const p = s.player;
  ctx.save();
  // Top-left panel: health + hunger.
  ctx.fillStyle = 'rgba(12,24,18,0.72)';
  roundRect(ctx, 14, 12, 300, 86, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  drawHeartIcon(ctx, 34, 31, 8, '#ff6b6b');
  ctx.fillStyle = '#fff';
  ctx.fillText('HEALTH', 46, 32);
  drawDrumstickIcon(ctx, 34, 65, 7, '#f5a623');
  ctx.fillStyle = '#fff';
  ctx.fillText('HUNGER', 46, 66);
  bar(ctx, 118, 20, 182, 22, p.hp / PLAYER.maxHp, '#e5484d', '#7d1f24');
  bar(ctx, 118, 54, 182, 22, p.hunger / PLAYER.maxHunger, '#f5a623', '#7d5a10');
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.ceil(p.hp)}`, 209, 32);
  ctx.fillText(`${Math.ceil(p.hunger)}`, 209, 66);

  // Top-center: day + sun/moon dial. The icon sits left of the text so the
  // moon never covers a letter.
  ctx.fillStyle = 'rgba(12,24,18,0.72)';
  roundRect(ctx, VIEW_W / 2 - 130, 12, 260, 62, 12);
  ctx.fill();
  const night = isNight(s);
  const iconX = VIEW_W / 2 - 100;
  const iconY = 43;
  ctx.fillStyle = night ? '#cfe4ff' : '#ffd23f';
  ctx.beginPath();
  ctx.arc(iconX, iconY, 11, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = '#8fb4e8';
    ctx.beginPath();
    ctx.arc(iconX - 3, iconY - 2, 3.2, 0, Math.PI * 2);
    ctx.arc(iconX + 3, iconY + 3, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(iconX + Math.cos(a) * 14, iconY + Math.sin(a) * 14);
      ctx.lineTo(iconX + Math.cos(a) * 18, iconY + Math.sin(a) * 18);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${s.day}  ·  ${phaseName(s).toUpperCase()}`, VIEW_W / 2 + 14, 44);

  // Top-right: score.
  ctx.fillStyle = 'rgba(12,24,18,0.72)';
  roundRect(ctx, VIEW_W - 214, 12, 200, 62, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`SCORE  ${s.score}`, VIEW_W - 114, 32);
  ctx.fillStyle = '#cfe4ff';
  ctx.font = '13px system-ui, sans-serif';
  drawMiniGhost(ctx, VIEW_W - 188, 56, 8);
  ctx.fillStyle = '#cfe4ff';
  ctx.fillText(`wraiths beaten ${s.wraithsBeaten}`, VIEW_W - 104, 56);

  // Bottom: inventory + build keys.
  const slots = [
    ['wood', 'Wood'],
    ['stone', 'Stone'],
    ['berry', 'Berry'],
    ['clam', 'Clam'],
    ['fiber', 'Fiber'],
  ];
  const bw = 62;
  const totalW = slots.length * (bw + 8) + 8;
  const bx = (VIEW_W - totalW) / 2;
  const by = VIEW_H - 78;
  ctx.fillStyle = 'rgba(12,24,18,0.72)';
  roundRect(ctx, bx - 8, by - 8, totalW + 16, 86, 12);
  ctx.fill();
  slots.forEach(([key, label], i) => {
    const x = bx + i * (bw + 8);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, x, by, bw, 56, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, by, bw, 56, 9);
    ctx.stroke();
    drawInvIcon(ctx, key, x + bw / 2, by + 20);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${s.inventory[key] ?? 0}`, x + bw / 2, by + 44);
    ctx.fillStyle = '#bcd6c3';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), x + bw / 2, by + 70);
  });
  // Build hints, right of inventory.
  ctx.fillStyle = 'rgba(12,24,18,0.72)';
  roundRect(ctx, VIEW_W - 268, VIEW_H - 86, 254, 72, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD  [1] Fire  2 wood + 1 stone', VIEW_W - 256, VIEW_H - 66);
  ctx.fillText('            [2] Shelter  4 wood + 2 fiber', VIEW_W - 256, VIEW_H - 46);
  ctx.fillText('            [3] Spikes  1 wood + 1 stone', VIEW_W - 256, VIEW_H - 26);

  // Move/eat hints, bottom-left.
  ctx.fillStyle = 'rgba(12,24,18,0.55)';
  roundRect(ctx, 14, VIEW_H - 86, 268, 72, 12);
  ctx.fill();
  ctx.fillStyle = '#e8f2e8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move    E — gather', 26, VIEW_H - 66);
  ctx.fillText('SPACE / click — spear    F — eat berry', 26, VIEW_H - 46);
  ctx.fillText('C — cook clam at a fire    P — pause', 26, VIEW_H - 26);

  // Toasts.
  ctx.textAlign = 'center';
  let ty = 108;
  for (const m of s.messages) {
    ctx.globalAlpha = clamp(m.ttl, 0, 1);
    ctx.fillStyle = 'rgba(12,24,18,0.72)';
    const w = ctx.measureText(m.text).width + 28;
    roundRect(ctx, VIEW_W / 2 - w / 2, ty, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(m.text, VIEW_W / 2, ty + 16);
    ty += 38;
  }
  ctx.globalAlpha = 1;

  // Objective banner under the day dial.
  const objective = s.structures.some((st) => st.kind === S_FIRE)
    ? (night ? 'Night — stay by the fire, drive the wraiths back!' : 'Gather wood, stone and food — the tide comes at night')
    : 'Gather 2 wood + 1 stone, then press [1] to build a campfire';
  ctx.fillStyle = 'rgba(12,24,18,0.55)';
  const ow = ctx.measureText(objective).width + 30;
  roundRect(ctx, VIEW_W / 2 - ow / 2, 82, ow, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(objective, VIEW_W / 2, 97);
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, color, dark) {
  ctx.fillStyle = dark;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
    ctx.fill();
  }
}

function drawTitle(ctx, world) {
  const s = world.state;
  ctx.save();
  // Sunset sea backdrop drawn from the world itself.
  ctx.fillStyle = '#1d5f8a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 300, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a76a8';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(0, 430 + i * 60, VIEW_W, 26);
  }
  ctx.fillStyle = 'rgba(12,24,18,0.88)';
  roundRect(ctx, VIEW_W / 2 - 330, 120, 660, 250, 18);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBERFALL', VIEW_W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Survive the tide. Keep the fire lit.', VIEW_W / 2, 242);
  ctx.fillStyle = '#cfe4ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Gather wood, stone, berries and clams by day.', VIEW_W / 2, 292);
  ctx.fillText('Build a campfire and a shelter before dusk.', VIEW_W / 2, 318);
  ctx.fillText('At night the tide wraiths come out of the sea.', VIEW_W / 2, 344);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to play', VIEW_W / 2, 470);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WASD move · E gather · SPACE spear · 1/2/3 build · F eat · C cook', VIEW_W / 2, 510);
  ctx.restore();
}

function drawGameOver(ctx, world) {
  const s = world.state;
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('THE TIDE TOOK YOU', VIEW_W / 2, 300);
  ctx.fillStyle = '#fff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(s.causeOfDeath, VIEW_W / 2, 344);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`You survived ${s.day - 1} day${s.day - 1 === 1 ? '' : 's'} · score ${s.score} · ${s.wraithsBeaten} wraiths beaten`, VIEW_W / 2, 400);
  ctx.fillStyle = '#cfe4ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 452);
  ctx.restore();
}

/** Draw one frame. `screen` is title / play / over. `t` is wall seconds for animation. */
export function drawGame(ctx, world, screen, t) {
  const s = world.state;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world);
    return;
  }

  // Camera follows the player, clamped to the island.
  const camX = clamp(s.player.x - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W));
  const camY = clamp(s.player.y - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H));
  ctx.save();
  ctx.translate(-camX, -camY);

  const c0 = Math.max(0, Math.floor(camX / TILE) - 1);
  const c1 = Math.min(WORLD_COLS - 1, Math.ceil((camX + VIEW_W) / TILE) + 1);
  const r0 = Math.max(0, Math.floor(camY / TILE) - 1);
  const r1 = Math.min(WORLD_ROWS - 1, Math.ceil((camY + VIEW_H) / TILE) + 1);
  for (let row = r0; row <= r1; row += 1) {
    for (let col = c0; col <= c1; col += 1) {
      drawTile(ctx, col, row, world.tiles[row * WORLD_COLS + col], t);
    }
  }

  // Gather progress ring on the node being worked.
  for (const node of world.nodes) {
    if (node.amount <= 0) continue;
    const sway = Math.sin(t * 1.2 + node.sway) * 0.08;
    const bare = node.amount < node.max;
    if (node.kind === N_PALM) drawPalm(ctx, node.x, node.y, sway, bare);
    else if (node.kind === N_ROCK) drawRock(ctx, node.x, node.y, bare);
    else if (node.kind === N_BERRY) drawBerryBush(ctx, node.x, node.y, bare);
    else if (node.kind === N_CLAM) drawClam(ctx, node.x, node.y, bare);
    else drawTuft(ctx, node.x, node.y, bare);
  }
  if (s.player.gatherTarget && s.player.gatherTimer > 0) {
    const n = s.player.gatherTarget;
    const frac = s.player.gatherTimer / 0.55;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(n.x, n.y - 18, 14, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }

  for (const st of s.structures) {
    if (st.kind === S_FIRE) drawCampfire(ctx, st.x, st.y, t);
    else if (st.kind === S_SHELTER) drawShelter(ctx, st.x, st.y);
    else drawSpikes(ctx, st.x, st.y);
  }

  // Ember pickups.
  for (const pk of s.pickups) {
    const pulse = 1 + Math.sin(t * 6 + pk.x) * 0.15;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(pk.x, pk.y, 7 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff2c0';
    ctx.beginPath();
    ctx.arc(pk.x, pk.y, 3.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const w of s.wraiths) drawWraith(ctx, w, t);
  drawPlayer(ctx, s.player, t);

  // --- night + rain, drawn in world space so the light follows the camera ---
  // The dark stays dark: light is ADDED around fires and the player, never a
  // hole punched out of the dark (that read as flat daylight blobs).
  const light = daylight(s);
  if (light < 1) {
    const dark = (1 - light) * 0.72;
    ctx.fillStyle = `rgba(8,16,48,${dark.toFixed(3)})`;
    ctx.fillRect(camX, camY, VIEW_W, VIEW_H);
    // Warm pools of firelight, cool breath of light around the player.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const st of s.structures) {
      if (st.kind !== S_FIRE) continue;
      const g = ctx.createRadialGradient(st.x, st.y, 6, st.x, st.y, RATES.fireLightRadius);
      g.addColorStop(0, 'rgba(255,160,50,0.42)');
      g.addColorStop(0.55, 'rgba(255,120,30,0.16)');
      g.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(st.x, st.y, RATES.fireLightRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    const pg = ctx.createRadialGradient(s.player.x, s.player.y, 4, s.player.x, s.player.y, RATES.playerLightRadius);
    pg.addColorStop(0, 'rgba(190,220,255,0.20)');
    pg.addColorStop(1, 'rgba(190,220,255,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(s.player.x, s.player.y, RATES.playerLightRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Luminous things shine through the dark: flames, wraiths, the player.
    for (const st of s.structures) {
      if (st.kind === S_FIRE) drawCampfire(ctx, st.x, st.y, t);
    }
    for (const w of s.wraiths) drawWraith(ctx, w, t);
    drawPlayer(ctx, s.player, t);
  }

  if (s.raining) {
    ctx.strokeStyle = 'rgba(200,220,255,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 60; i += 1) {
      const rx = camX + ((i * 137.5 + t * 320) % (VIEW_W + 40)) - 20;
      const ry = camY + ((i * 89.3 + t * 520) % (VIEW_H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
      ctx.stroke();
    }
  }
  ctx.restore();

  drawHud(ctx, world, screen);
  if (screen === SCREEN_OVER) drawGameOver(ctx, world);
  if (s.player.hurtFlash > 0) {
    ctx.fillStyle = `rgba(229,72,77,${(s.player.hurtFlash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
