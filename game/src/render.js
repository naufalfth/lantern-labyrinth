// Canvas rendering: stone labyrinth, lantern darkness, HUD, minimap and the
// title / pause / end screens. Everything is drawn from code — no assets.
import { LEVELS, OIL_MAX, SHARDS_PER_LEVEL, TILE, VIEW } from './config.js';
import { BARS, WALL } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const INK = '#f3ead8';
const DIM = '#b8ab90';

function tileHash(x, y, levelIndex) {
  let h = (x * 374761393 + y * 668265263 + levelIndex * 974634) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m + ':' + String(s).padStart(2, '0');
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-11, -4, -5, -13, 0, -6);
  ctx.bezierCurveTo(5, -13, 11, -4, 0, 6);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff6b81' : 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.restore();
}

function drawShard(ctx, x, y, size, t, held) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.4 + x) * 2);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 2.4);
  glow.addColorStop(0, held ? 'rgba(255,170,80,0.55)' : 'rgba(255,140,50,0.4)');
  glow.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.62, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.62, 0);
  ctx.closePath();
  ctx.fillStyle = '#ff9a3d';
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(size * 0.32, 0);
  ctx.lineTo(0, size * 0.55);
  ctx.lineTo(-size * 0.32, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, ready: false };

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    canvas.style.width = Math.floor(VIEW.width * scale) + 'px';
    canvas.style.height = Math.floor(VIEW.height * scale) + 'px';
  }

  function drawWorld(state, t) {
    const level = state.level;
    const player = level.player;
    const worldW = level.spec.cols * TILE;
    const worldH = level.spec.rows * TILE;
    const targetX = worldW <= VIEW.width
      ? (worldW - VIEW.width) / 2
      : Math.max(0, Math.min(worldW - VIEW.width, player.x * TILE - VIEW.width / 2));
    const targetY = worldH <= VIEW.height
      ? (worldH - VIEW.height) / 2
      : Math.max(0, Math.min(worldH - VIEW.height, player.y * TILE - VIEW.height / 2));
    if (!camera.ready) {
      camera.x = targetX;
      camera.y = targetY;
      camera.ready = true;
    } else {
      camera.x += (targetX - camera.x) * 0.12;
      camera.y += (targetY - camera.y) * 0.12;
    }
    let shakeX = 0;
    let shakeY = 0;
    if (level.shake > 0) {
      shakeX = Math.sin(t * 70) * 5 * level.shake;
      shakeY = Math.cos(t * 63) * 4 * level.shake;
    }
    const camX = camera.x + shakeX;
    const camY = camera.y + shakeY;
    ctx.fillStyle = '#0b0e17';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    const x0 = Math.max(0, Math.floor(camX / TILE) - 1);
    const y0 = Math.max(0, Math.floor(camY / TILE) - 1);
    const x1 = Math.min(level.spec.cols - 1, Math.ceil((camX + VIEW.width) / TILE) + 1);
    const y1 = Math.min(level.spec.rows - 1, Math.ceil((camY + VIEW.height) / TILE) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const sx = x * TILE - camX;
        const sy = y * TILE - camY;
        const cell = level.grid[y][x];
        const v = tileHash(x, y, state.levelIndex);
        if (cell === WALL) {
          ctx.fillStyle = v > 0.5 ? '#3a4470' : '#343e66';
          ctx.fillRect(sx, sy, TILE, TILE);
          ctx.fillStyle = '#5a68a3';
          ctx.fillRect(sx, sy, TILE, 7);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(sx, sy + TILE - 6, TILE, 6);
          if (v > 0.82) {
            ctx.fillStyle = 'rgba(255,255,255,0.07)';
            ctx.fillRect(sx + 8 + v * 18, sy + 16, 10, 3);
          }
        } else {
          ctx.fillStyle = v > 0.5 ? '#171c2e' : '#151a2a';
          ctx.fillRect(sx, sy, TILE, TILE);
          ctx.strokeStyle = 'rgba(120,135,190,0.08)';
          ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
          if (cell === BARS) {
            ctx.fillStyle = '#3a2f52';
            ctx.fillRect(sx, sy, TILE, TILE);
            ctx.fillStyle = level.barsOpen ? 'rgba(160,150,200,0.25)' : '#9a8fd0';
            for (let i = 0; i < 4; i += 1) ctx.fillRect(sx + 6 + i * 11, sy + 3, 4, TILE - 6);
          }
        }
      }
    }

    const toScreen = (wx, wy) => ({ x: wx * TILE - camX, y: wy * TILE - camY });

    // Exit gate: a glowing arch, sealed grey until the shards open it.
    {
      const p = toScreen(level.exit.x, level.exit.y);
      const open = level.exit.open;
      const pulse = 0.75 + Math.sin(t * 3) * 0.25;
      if (open) {
        const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, TILE * 2.2);
        glow.addColorStop(0, 'rgba(120,255,190,' + 0.4 * pulse + ')');
        glow.addColorStop(1, 'rgba(120,255,190,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, TILE * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = open ? '#2e7d5b' : '#3c4358';
      roundRect(ctx, p.x - 17, p.y - 20, 34, 40, 14);
      ctx.fill();
      ctx.fillStyle = open ? '#a9ffd2' : '#6b748c';
      roundRect(ctx, p.x - 10, p.y - 13, 20, 30, 9);
      ctx.fill();
      ctx.fillStyle = '#10131f';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(open ? 'EXIT' : 'SEALED', p.x, p.y + 30);
    }

    for (const portal of level.portals) {
      const p = toScreen(portal.x, portal.y);
      const spin = t * 2.2 + portal.pair * 1.7;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(spin);
      ctx.strokeStyle = '#8fd0ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0.3, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = '#c9ecff';
      ctx.beginPath();
      ctx.arc(0, 0, 9, Math.PI, Math.PI * 2.3);
      ctx.stroke();
      ctx.restore();
    }

    if (level.lever) {
      const p = toScreen(level.lever.x, level.lever.y);
      ctx.fillStyle = '#55456e';
      roundRect(ctx, p.x - 11, p.y + 6, 22, 9, 3);
      ctx.fill();
      ctx.strokeStyle = level.lever.pulled ? '#8f86b8' : '#e6d9ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 8);
      ctx.lineTo(p.x + (level.lever.pulled ? 11 : -11), p.y - 12);
      ctx.stroke();
      ctx.fillStyle = level.lever.pulled ? '#8f86b8' : '#ff5d5d';
      ctx.beginPath();
      ctx.arc(p.x + (level.lever.pulled ? 12 : -12), p.y - 13, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const gem of level.gems) {
      if (gem.taken) continue;
      const p = toScreen(gem.x, gem.y + Math.sin(t * 3 + gem.x * 2) * 0.05);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7fe7d2';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = '#d9fff5';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
    for (const flask of level.oils) {
      if (flask.taken) continue;
      const p = toScreen(flask.x, flask.y);
      ctx.fillStyle = '#8a5a1e';
      roundRect(ctx, p.x - 7, p.y - 4, 14, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#ffc46b';
      roundRect(ctx, p.x - 5, p.y - 1, 10, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#5c3d12';
      ctx.fillRect(p.x - 3, p.y - 10, 6, 6);
    }
    for (const heart of level.hearts) {
      if (!heart.taken) {
        const p = toScreen(heart.x, heart.y);
        drawHeart(ctx, p.x, p.y + 4, 22, true);
      }
    }
    for (const shard of level.shards) {
      if (!shard.taken) {
        const p = toScreen(shard.x, shard.y);
        drawShard(ctx, p.x, p.y, 13, t, false);
      }
    }

    // Sentries: hooded shadows with ember eyes; redder when chasing.
    for (const sentry of level.sentries) {
      const p = toScreen(sentry.x, sentry.y + Math.sin(t * 4 + sentry.phase) * 0.04);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sentry.chasing ? '#3d1226' : '#1b1f33';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.quadraticCurveTo(14, -8, 12, 13);
      ctx.quadraticCurveTo(6, 8, 0, 13);
      ctx.quadraticCurveTo(-6, 8, -12, 13);
      ctx.quadraticCurveTo(-14, -8, 0, -17);
      ctx.fill();
      ctx.fillStyle = sentry.chasing ? '#ff4d4d' : '#ffb066';
      ctx.beginPath();
      ctx.arc(-4.5, -4, 2.4, 0, Math.PI * 2);
      ctx.arc(4.5, -4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player: the lantern keeper.
    {
      const p = toScreen(player.x, player.y);
      const blink = player.invuln > 0 && Math.floor(t * 14) % 2 === 0;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (blink) ctx.globalAlpha = 0.35;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 15, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      const bob = (player.vx !== 0 || player.vy !== 0) ? Math.sin(t * 12) * 1.6 : 0;
      ctx.translate(0, bob);
      ctx.fillStyle = '#7a4a21';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(11, -6, 9, 13);
      ctx.lineTo(-9, 13);
      ctx.quadraticCurveTo(-11, -6, 0, -14);
      ctx.fill();
      ctx.fillStyle = '#f2c99a';
      ctx.beginPath();
      ctx.arc(0, -8, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a2c12';
      ctx.beginPath();
      ctx.arc(0, -11, 7, Math.PI, Math.PI * 2);
      ctx.fill();
      // Lantern in the facing hand.
      const lx = player.facing * 13;
      ctx.strokeStyle = '#2c1c0c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.facing * 6, 0);
      ctx.lineTo(lx, 2);
      ctx.stroke();
      ctx.fillStyle = '#ffca7a';
      roundRect(ctx, lx - 4, 0, 8, 11, 2);
      ctx.fill();
      ctx.fillStyle = '#fff3cf';
      ctx.fillRect(lx - 2, 3, 4, 5);
      ctx.restore();
    }

    for (const p of level.particles) {
      const s = toScreen(p.x, p.y);
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Lantern darkness: a radial hole of light around the keeper, with small
    // holes punched for shards and the open gate so goals glimmer in the dark.
    const oilShare = level.oil / OIL_MAX;
    const flicker = 1 + Math.sin(t * 9.3) * 0.02 + Math.sin(t * 23.7) * 0.015;
    const lightTiles = (2.1 + (state.difficulty.light - 2.1) * (0.35 + 0.65 * oilShare)) * flicker;
    const pp = toScreen(player.x, player.y);
    const dark = ctx.createRadialGradient(pp.x, pp.y, lightTiles * TILE * 0.35, pp.x, pp.y, lightTiles * TILE);
    dark.addColorStop(0, 'rgba(4,5,12,0)');
    dark.addColorStop(0.55, 'rgba(4,5,12,0.14)');
    dark.addColorStop(1, 'rgba(3,4,10,0.82)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const shard of level.shards) {
      if (shard.taken) continue;
      const p = toScreen(shard.x, shard.y);
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 46);
      g.addColorStop(0, 'rgba(255,150,60,0.35)');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    for (const f of level.floaters) {
      const s = toScreen(f.x, f.y - f.age * 0.7);
      ctx.globalAlpha = Math.max(0, 1 - f.age / 1.4);
      ctx.fillStyle = f.colour;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, s.x, s.y - 18);
    }
    ctx.globalAlpha = 1;
    return { camX, camY };
  }

  function drawHud(state, t) {
    const level = state.level;
    ctx.fillStyle = 'rgba(9,11,20,0.88)';
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.fillStyle = 'rgba(255,196,107,0.5)';
    ctx.fillRect(0, 64, VIEW.width, 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('Depth ' + (state.levelIndex + 1) + '/' + LEVELS.length + ' · ' + level.spec.name, 18, 27);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText(state.difficulty.label + ' · par ' + formatTime(level.spec.par), 18, 48);

    for (let i = 0; i < Math.max(3, state.hearts); i += 1) {
      drawHeart(ctx, 330 + i * 26, 24, 20, i < state.hearts);
    }
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('HEARTS', 318, 52);

    const held = level.shards.filter((s) => s.taken).length;
    for (let i = 0; i < SHARDS_PER_LEVEL; i += 1) {
      if (i < held) drawShard(ctx, 500 + i * 34, 22, 10, t, true);
      else {
        ctx.save();
        ctx.translate(500 + i * 34, 22);
        ctx.strokeStyle = 'rgba(255,170,90,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.fillStyle = DIM;
    ctx.fillText('EMBER SHARDS ' + held + '/' + SHARDS_PER_LEVEL, 478, 52);

    // Oil bar.
    ctx.fillStyle = DIM;
    ctx.fillText('LANTERN OIL', 640, 52);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, 640, 14, 150, 14, 7);
    ctx.fill();
    const oilShare = level.oil / OIL_MAX;
    ctx.fillStyle = oilShare > 0.3 ? '#ffc46b' : '#ff7a5c';
    if (oilShare > 0) {
      roundRect(ctx, 640, 14, 150 * oilShare, 14, 7);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(Math.ceil(level.oil) + '%', 798, 26);

    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('SCORE ' + state.score.toLocaleString('en-US'), 980, 28);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    ctx.fillText('TIME ' + formatTime(state.totalTime) + ' · GEMS ' + state.gemsTaken, 980, 50);
    ctx.textAlign = 'left';

    // Minimap: only explored cells, with keeper / shards / exit markers.
    const mapW = 168;
    const mapH = Math.round((mapW * level.spec.rows) / level.spec.cols);
    const mx = VIEW.width - mapW - 16;
    const my = 78;
    ctx.fillStyle = 'rgba(9,11,20,0.85)';
    roundRect(ctx, mx - 6, my - 22, mapW + 12, mapH + 30, 8);
    ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('MAP · explored', mx, my - 8);
    const cw = mapW / level.spec.cols;
    const ch = mapH / level.spec.rows;
    for (let y = 0; y < level.spec.rows; y += 1) {
      for (let x = 0; x < level.spec.cols; x += 1) {
        if (!level.explored[y][x]) continue;
        ctx.fillStyle = level.grid[y][x] === WALL ? '#39436b' : '#1d2440';
        ctx.fillRect(mx + x * cw, my + y * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    const mark = (wx, wy, colour, r) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(mx + wx * cw, my + wy * ch, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const shard of level.shards) if (!shard.taken && level.explored[shard.cell.y][shard.cell.x]) mark(shard.x, shard.y, '#ff9a3d', 3);
    if (level.explored[level.exit.cell.y][level.exit.cell.x]) mark(level.exit.x, level.exit.y, level.exit.open ? '#7dffbe' : '#8a93ad', 3.5);
    mark(level.player.x, level.player.y, '#ffe9a8', 3.5);

    // Objective message + controls hint.
    if (level.messageTime > 0) {
      ctx.globalAlpha = Math.min(1, level.messageTime);
      ctx.fillStyle = 'rgba(9,11,20,0.85)';
      const w = Math.min(760, 24 + level.message.length * 8.2);
      roundRect(ctx, (VIEW.width - w) / 2, 76, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(level.message, VIEW.width / 2, 98);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = 'rgba(9,11,20,0.75)';
    ctx.fillRect(0, VIEW.height - 30, VIEW.width, 30);
    ctx.fillStyle = DIM;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Move: WASD / arrows / drag · Pause: P · Restart: R · Mute: M · Collect 3 Ember Shards, then reach the Exit Gate', VIEW.width / 2, VIEW.height - 11);
    ctx.textAlign = 'left';
  }

  function drawPanel(title, lines, footer) {
    ctx.fillStyle = 'rgba(5,6,12,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 720;
    const h = 120 + lines.length * 30 + 70;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillStyle = 'rgba(14,17,30,0.97)';
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,107,0.65)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 18);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffc46b';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(title, VIEW.width / 2, y + 62);
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillStyle = line.colour || INK;
      ctx.font = (line.bold ? 'bold ' : '') + '17px system-ui, sans-serif';
      ctx.fillText(line.text, VIEW.width / 2, y + 108 + i * 30);
    });
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(footer, VIEW.width / 2, y + h - 26);
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best, t) {
    drawWorld(state, t);
    ctx.fillStyle = 'rgba(5,6,12,0.38)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    drawShard(ctx, VIEW.width / 2, 118, 26, t, true);
    ctx.fillStyle = '#ffc46b';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('LANTERN LABYRINTH', VIEW.width / 2, 196);
    ctx.fillStyle = INK;
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText('Five depths. Three ember shards each. One small flame against the dark.', VIEW.width / 2, 232);
    const lines = [
      'Explore a new labyrinth on every depth — your lantern reveals only what is near,',
      'and the map remembers where you have been. Gather 3 Ember Shards to unseal the',
      'Exit Gate, spend your lantern oil wisely, and slip past the Shadow Sentries',
      'that hunt by the shortest path. Portals and lever-opened shortcuts reward the bold.',
      '',
      'Move: WASD / arrow keys / drag      Pause: P      Restart: R      Mute: M',
    ];
    ctx.font = '16px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 286 + i * 26));
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Difficulty:  [1] Cozy    [2] Standard    [3] Nightmare      —      selected: ' + state.difficulty.label, VIEW.width / 2, 500);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#7dffbe';
    ctx.fillText('Press ENTER or tap to light the lantern', VIEW.width / 2, 552);
    if (best > 0) {
      ctx.fillStyle = DIM;
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText('Best score: ' + best.toLocaleString('en-US'), VIEW.width / 2, 588);
    }
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, t) {
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best, t);
      return;
    }
    drawWorld(state, t);
    drawHud(state, t);
    if (screen === SCREEN_PAUSE) {
      drawPanel('Paused', [
        { text: 'Depth ' + (state.levelIndex + 1) + ' — ' + state.level.spec.name, bold: true },
        { text: 'Score ' + state.score.toLocaleString('en-US') + ' · Time ' + formatTime(state.totalTime) + ' · Hearts ' + state.hearts },
        { text: 'Ember Shards ' + state.level.shards.filter((s) => s.taken).length + '/' + SHARDS_PER_LEVEL + ' · Lantern oil ' + Math.ceil(state.level.oil) + '%' },
      ], 'Press P to resume · R to restart');
    } else if (screen === SCREEN_OVER) {
      if (state.won) {
        drawPanel('The Hollow is Lit!', [
          { text: 'You carried the flame through all five depths.', bold: true, colour: '#7dffbe' },
          { text: 'Final score: ' + state.score.toLocaleString('en-US'), bold: true },
          { text: 'Time ' + formatTime(state.totalTime) + ' · Gems ' + state.gemsTaken + ' · Times caught ' + state.hitsTaken },
          { text: 'Hearts remaining: ' + state.hearts + ' · Difficulty: ' + state.difficulty.label },
          { text: best > 0 ? 'Best score: ' + Math.max(best, state.score).toLocaleString('en-US') : 'A new best score!' },
        ], 'Press ENTER to play again');
      } else {
        drawPanel('The Flame Goes Out', [
          { text: 'The Shadow Sentries caught you on Depth ' + (state.levelIndex + 1) + ' — ' + state.level.spec.name + '.', bold: true, colour: '#ff9a9a' },
          { text: 'Score: ' + state.score.toLocaleString('en-US') + ' · Time ' + formatTime(state.totalTime) },
          { text: 'Gems ' + state.gemsTaken + ' · Ember Shards this depth: ' + state.level.shards.filter((s) => s.taken).length + '/' + SHARDS_PER_LEVEL },
          { text: 'Tip: walls hide you — a sentry only chases along a short path.' },
        ], 'Press ENTER to try again');
      }
    }
  }

  return { draw, resize, resetCamera: () => { camera.ready = false; } };
}
