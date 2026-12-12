// The simulation: player, sentries, shards, portals, lever and bars, oil and
// score. Pure state + step(dt, input) so the screenshot autopilot can play the
// exact same rules a person does.
import { DIFFICULTIES, LEVELS, OIL_FLASK, OIL_MAX, PLAYER, SCORE, SHARDS_PER_LEVEL } from './config.js';
import { BARS, bfsDistances, bfsPath, floorCells, generateMaze, isSolid } from './maze.js';
import { makeRng, shuffled } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_SHARD = 1;
export const EVENT_HURT = 2;
export const EVENT_CLEAR = 4;
export const EVENT_OVER = 8;
export const EVENT_GATE = 16;
export const EVENT_PICKUP = 32;

function centre(cell) {
  return { x: cell.x + 0.5, y: cell.y + 0.5 };
}

function farCells(dist, floors, minDist) {
  return floors.filter((c) => dist[c.y][c.x] >= minDist && dist[c.y][c.x] !== Infinity);
}

export function createWorld(seed, difficultyIndex = 1) {
  const difficulty = DIFFICULTIES[difficultyIndex] || DIFFICULTIES[1];
  const state = {
    seed,
    difficulty,
    levelIndex: 0,
    score: 0,
    hearts: PLAYER.hearts,
    totalTime: 0,
    gemsTaken: 0,
    hitsTaken: 0,
    finished: false,
    won: false,
    level: null,
  };

  function buildLevel(index) {
    const spec = LEVELS[index];
    const rng = makeRng(seed + index * 7919);
    const grid = generateMaze(rng, spec.cols, spec.rows);
    const floors = floorCells(grid);
    const start = { x: 1, y: 1 };
    const dist = bfsDistances(grid, start, true);
    let exit = start;
    let bestDist = -1;
    for (const c of floors) {
      if (dist[c.y][c.x] > bestDist) {
        bestDist = dist[c.y][c.x];
        exit = c;
      }
    }
    const used = new Set([start.x + ',' + start.y, exit.x + ',' + exit.y]);
    const takeFar = (minDist, count) => {
      const pool = shuffled(rng, farCells(dist, floors, minDist).filter((c) => !used.has(c.x + ',' + c.y)));
      const taken = pool.slice(0, count);
      for (const c of taken) used.add(c.x + ',' + c.y);
      return taken;
    };
    const shards = takeFar(Math.floor(bestDist * 0.45), SHARDS_PER_LEVEL).map((c) => ({ ...centre(c), cell: c, taken: false }));
    const gems = takeFar(3, spec.gems).map((c) => ({ ...centre(c), cell: c, taken: false }));
    const oils = takeFar(5, spec.oils).map((c) => ({ ...centre(c), cell: c, taken: false }));
    const heartCells = index >= 1 ? takeFar(8, 1) : [];
    const hearts = heartCells.map((c) => ({ ...centre(c), cell: c, taken: false }));
    let portals = [];
    if (spec.portals) {
      const pair = takeFar(Math.floor(bestDist * 0.3), 2);
      if (pair.length === 2) portals = pair.map((c, i) => ({ ...centre(c), cell: c, pair: 1 - i }));
    }
    let lever = null;
    let barsCell = null;
    if (spec.lever) {
      const leverCells = takeFar(4, 1);
      if (leverCells.length === 1) lever = { ...centre(leverCells[0]), cell: leverCells[0], pulled: false };
      // Bar a wall cell on a braided loop near the middle: a shortcut that only
      // opens with the lever. Find a wall joining two floors mid-map.
      const midX = Math.floor(spec.cols / 2);
      const midY = Math.floor(spec.rows / 2);
      let bestScore = Infinity;
      for (let y = 1; y < spec.rows - 1; y += 1) {
        for (let x = 1; x < spec.cols - 1; x += 1) {
          if (grid[y][x] !== 1) continue;
          const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
          const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
          if (horiz === vert) continue;
          const score = Math.abs(x - midX) + Math.abs(y - midY);
          if (score < bestScore) {
            bestScore = score;
            barsCell = { x, y };
          }
        }
      }
      if (barsCell) grid[barsCell.y][barsCell.x] = BARS;
    }
    const sentryCells = takeFar(9, spec.sentries);
    const sentries = sentryCells.map((c, i) => ({
      x: c.x + 0.5,
      y: c.y + 0.5,
      home: c,
      path: [],
      repath: i * 0.13,
      patrolTarget: null,
      chasing: false,
      phase: rng() * Math.PI * 2,
    }));
    const explored = [];
    for (let y = 0; y < spec.rows; y += 1) explored.push(new Array(spec.cols).fill(false));
    return {
      spec,
      rng,
      grid,
      explored,
      start,
      exit: { ...centre(exit), cell: exit, open: false },
      shards,
      gems,
      oils,
      hearts,
      portals,
      lever,
      barsCell,
      barsOpen: !spec.lever,
      sentries,
      player: { x: 1.5, y: 1.5, vx: 0, vy: 0, facing: 1, invuln: 0, portalCool: 0 },
      oil: OIL_MAX,
      time: 0,
      hitsThisLevel: 0,
      message: '',
      messageTime: 0,
      particles: [],
      floaters: [],
      shake: 0,
    };
  }

  function reset() {
    state.levelIndex = 0;
    state.score = 0;
    state.hearts = PLAYER.hearts;
    state.totalTime = 0;
    state.gemsTaken = 0;
    state.hitsTaken = 0;
    state.finished = false;
    state.won = false;
    state.level = buildLevel(0);
    state.level.message = 'Find 3 Ember Shards to open the Exit Gate';
    state.level.messageTime = 4;
  }

  function collide(level, x, y, radius) {
    const minX = Math.floor(x - radius);
    const maxX = Math.floor(x + radius);
    const minY = Math.floor(y - radius);
    const maxY = Math.floor(y + radius);
    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        if (!isSolid(level.grid, cx, cy, level.barsOpen)) continue;
        const nearX = Math.max(cx, Math.min(x, cx + 1));
        const nearY = Math.max(cy, Math.min(y, cy + 1));
        const dx = x - nearX;
        const dy = y - nearY;
        if (dx * dx + dy * dy < radius * radius) return true;
      }
    }
    return false;
  }

  function moveActor(level, actor, dx, dy, radius) {
    if (!collide(level, actor.x + dx, actor.y, radius)) actor.x += dx;
    if (!collide(level, actor.x, actor.y + dy, radius)) actor.y += dy;
  }

  function burst(level, x, y, colour, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = level.rng() * Math.PI * 2;
      const speed = 0.8 + level.rng() * 2.2;
      level.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        life: 0.5 + level.rng() * 0.5,
        age: 0,
        colour,
      });
    }
  }

  function floatText(level, x, y, text, colour) {
    level.floaters.push({ x, y, text, colour, age: 0 });
  }

  function say(level, text, seconds = 3) {
    level.message = text;
    level.messageTime = seconds;
  }

  function followPath(level, actor, dt, speed) {
    if (actor.path.length === 0) return;
    const target = centre(actor.path[0]);
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.08) {
      actor.path.shift();
      return;
    }
    const stepLen = Math.min(len, speed * dt);
    moveActor(level, actor, (dx / len) * stepLen, (dy / len) * stepLen, 0.3);
  }

  function step(dt, input) {
    const level = state.level;
    if (!level || state.finished) return EVENT_NONE;
    let events = EVENT_NONE;
    level.time += dt;
    state.totalTime += dt;
    if (level.messageTime > 0) level.messageTime -= dt;
    if (level.shake > 0) level.shake = Math.max(0, level.shake - dt * 2.4);
    const player = level.player;
    if (player.invuln > 0) player.invuln -= dt;
    if (player.portalCool > 0) player.portalCool -= dt;

    // Movement: normalised input, axis-separated collision for smooth wall slides.
    let mx = input.x || 0;
    let my = input.y || 0;
    const mlen = Math.hypot(mx, my);
    if (mlen > 1) {
      mx /= mlen;
      my /= mlen;
    }
    if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
    moveActor(level, player, mx * PLAYER.speed * dt, my * PLAYER.speed * dt, PLAYER.radius);
    player.vx = mx;
    player.vy = my;

    // Lantern oil drains; the light radius render reads oil from here.
    level.oil = Math.max(0, level.oil - difficulty.oilDrain * dt);

    // Explored memory for the minimap: cells within lantern reach.
    const pc = { x: Math.floor(player.x), y: Math.floor(player.y) };
    const reach = Math.ceil(difficulty.light);
    for (let y = pc.y - reach; y <= pc.y + reach; y += 1) {
      for (let x = pc.x - reach; x <= pc.x + reach; x += 1) {
        if (y < 0 || x < 0 || y >= level.spec.rows || x >= level.spec.cols) continue;
        const dx = x + 0.5 - player.x;
        const dy = y + 0.5 - player.y;
        if (dx * dx + dy * dy <= difficulty.light * difficulty.light) level.explored[y][x] = true;
      }
    }

    const near = (item, radius) => Math.hypot(item.x - player.x, item.y - player.y) < radius;
    for (const gem of level.gems) {
      if (!gem.taken && near(gem, 0.5)) {
        gem.taken = true;
        state.gemsTaken += 1;
        state.score += SCORE.gem;
        burst(level, gem.x, gem.y, '#7fe7d2', 8);
        floatText(level, gem.x, gem.y, '+' + SCORE.gem, '#7fe7d2');
        events |= EVENT_PICKUP;
      }
    }
    for (const flask of level.oils) {
      if (!flask.taken && near(flask, 0.55)) {
        flask.taken = true;
        level.oil = Math.min(OIL_MAX, level.oil + OIL_FLASK);
        state.score += SCORE.oil;
        burst(level, flask.x, flask.y, '#ffc46b', 10);
        floatText(level, flask.x, flask.y, 'OIL +' + OIL_FLASK, '#ffc46b');
        events |= EVENT_PICKUP;
      }
    }
    for (const heart of level.hearts) {
      if (!heart.taken && near(heart, 0.55)) {
        heart.taken = true;
        state.hearts = Math.min(5, state.hearts + 1);
        state.score += SCORE.heart;
        burst(level, heart.x, heart.y, '#ff8fa3', 12);
        floatText(level, heart.x, heart.y, '+1 HEART', '#ff8fa3');
        events |= EVENT_PICKUP;
      }
    }
    for (const shard of level.shards) {
      if (!shard.taken && near(shard, 0.6)) {
        shard.taken = true;
        state.score += SCORE.shard;
        burst(level, shard.x, shard.y, '#ff9a3d', 18);
        const held = level.shards.filter((s) => s.taken).length;
        floatText(level, shard.x, shard.y, 'EMBER SHARD ' + held + '/' + SHARDS_PER_LEVEL, '#ffb066');
        events |= EVENT_SHARD;
        if (held >= SHARDS_PER_LEVEL) {
          level.exit.open = true;
          say(level, 'The Exit Gate is open — reach the glowing gate!', 4);
          events |= EVENT_GATE;
        } else {
          say(level, 'Ember Shard ' + held + ' of ' + SHARDS_PER_LEVEL + ' — ' + (SHARDS_PER_LEVEL - held) + ' to go', 3);
        }
      }
    }
    if (level.lever && !level.lever.pulled && near(level.lever, 0.6)) {
      level.lever.pulled = true;
      level.barsOpen = true;
      burst(level, level.lever.x, level.lever.y, '#c9b8ff', 14);
      floatText(level, level.lever.x, level.lever.y, 'BARRED GATE OPEN', '#c9b8ff');
      say(level, 'You pull the lever — a barred shortcut grinds open', 3.5);
      events |= EVENT_GATE;
    }
    if (player.portalCool <= 0) {
      for (const portal of level.portals) {
        if (near(portal, 0.45)) {
          const other = level.portals[portal.pair];
          burst(level, player.x, player.y, '#8fd0ff', 16);
          player.x = other.x;
          player.y = other.y;
          player.portalCool = 1.2;
          burst(level, player.x, player.y, '#8fd0ff', 16);
          floatText(level, player.x, player.y, 'PORTAL', '#8fd0ff');
          events |= EVENT_PICKUP;
          break;
        }
      }
    }

    // Sentries: patrol between far floor cells; chase by BFS when the player
    // is within sight range (path length, so walls genuinely hide you).
    for (const sentry of level.sentries) {
      sentry.repath -= dt;
      const sc = { x: Math.floor(sentry.x), y: Math.floor(sentry.y) };
      const toPlayer = bfsPath(level.grid, sc, pc, level.barsOpen);
      const pathLen = toPlayer ? toPlayer.length : Infinity;
      sentry.chasing = pathLen <= difficulty.sight;
      if (sentry.chasing) {
        if (sentry.repath <= 0) {
          sentry.path = toPlayer || [];
          sentry.repath = 0.35;
        }
        followPath(level, sentry, dt, difficulty.chaseSpeed);
      } else {
        if (sentry.path.length === 0 || sentry.repath <= 0) {
          const dist = bfsDistances(level.grid, sc, level.barsOpen);
          const options = floorCells(level.grid).filter((c) => dist[c.y][c.x] >= 6 && dist[c.y][c.x] <= 14);
          if (options.length > 0) {
            const target = options[Math.floor(level.rng() * options.length)];
            sentry.path = bfsPath(level.grid, sc, target, level.barsOpen) || [];
          }
          sentry.repath = 2.5;
        }
        followPath(level, sentry, dt, difficulty.sentrySpeed);
      }
      if (player.invuln <= 0 && Math.hypot(sentry.x - player.x, sentry.y - player.y) < 0.55) {
        state.hearts -= 1;
        state.hitsTaken += 1;
        level.hitsThisLevel += 1;
        player.invuln = 1.6;
        level.shake = 1;
        const dx = player.x - sentry.x;
        const dy = player.y - sentry.y;
        const len = Math.hypot(dx, dy) || 1;
        moveActor(level, player, (dx / len) * 0.9, (dy / len) * 0.9, PLAYER.radius);
        burst(level, player.x, player.y, '#ff6b6b', 14);
        floatText(level, player.x, player.y, 'CAUGHT! -1 HEART', '#ff8a8a');
        events |= EVENT_HURT;
        if (state.hearts <= 0) {
          state.finished = true;
          state.won = false;
          events |= EVENT_OVER;
          return events;
        }
        say(level, 'A Shadow Sentry caught you! ' + state.hearts + (state.hearts === 1 ? ' heart' : ' hearts') + ' left', 3);
      }
    }

    // Exit: only once every shard is held.
    if (level.exit.open && near(level.exit, 0.6)) {
      const parBonus = Math.max(0, Math.floor(level.spec.par - level.time)) * SCORE.parSecond;
      const noHitBonus = level.hitsThisLevel === 0 ? SCORE.noHit : 0;
      state.score += SCORE.clear + parBonus + noHitBonus;
      events |= EVENT_CLEAR;
      if (state.levelIndex >= LEVELS.length - 1) {
        state.finished = true;
        state.won = true;
        events |= EVENT_OVER;
      } else {
        state.levelIndex += 1;
        const clearedName = level.spec.name;
        state.level = buildLevel(state.levelIndex);
        say(state.level, clearedName + ' cleared! +' + (SCORE.clear + parBonus + noHitBonus) + ' — Depth ' + (state.levelIndex + 1) + ': ' + state.level.spec.name, 4.5);
      }
      return events;
    }

    // Particles and floating texts age out.
    for (const p of level.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.2 * dt;
    }
    level.particles = level.particles.filter((p) => p.age < p.life);
    for (const f of level.floaters) f.age += dt;
    level.floaters = level.floaters.filter((f) => f.age < 1.4);
    return events;
  }

  reset();
  return { state, step, reset, buildLevel };
}
