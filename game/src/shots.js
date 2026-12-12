// Screenshot scenes (?shot=start|play|deep|end): each plays the real rules
// forward with a danger-aware BFS autopilot — nearest shard first, oil when
// the lantern runs low, then the exit gate — so every frame is a genuine
// moment of a genuine run, identical per seed.
import { STEP } from './config.js';
import { isSolid } from './maze.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_CLEAR } from './world.js';

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

// Shortest path that treats cells near a sentry as costly: a Dijkstra pass
// where stepping close to a sentry adds a heavy penalty, so the pilot routes
// around danger the way a careful player does.
function safePath(level, start, goal) {
  const rows = level.spec.rows;
  const cols = level.spec.cols;
  const danger = new Set();
  for (const sentry of level.sentries) {
    const sx = Math.floor(sentry.x);
    const sy = Math.floor(sentry.y);
    for (let y = sy - 2; y <= sy + 2; y += 1) {
      for (let x = sx - 2; x <= sx + 2; x += 1) {
        if (Math.abs(x - sx) + Math.abs(y - sy) <= 2) danger.add(x + ',' + y);
      }
    }
  }
  const cost = new Map([[start.x + ',' + start.y, 0]]);
  const prev = new Map();
  const frontier = [{ x: start.x, y: start.y, c: 0 }];
  while (frontier.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < frontier.length; i += 1) if (frontier[i].c < frontier[bestIndex].c) bestIndex = i;
    const cell = frontier.splice(bestIndex, 1)[0];
    if (cell.x === goal.x && cell.y === goal.y) {
      const path = [];
      let cur = cell;
      while (!(cur.x === start.x && cur.y === start.y)) {
        path.push({ x: cur.x, y: cur.y });
        cur = prev.get(cur.x + ',' + cur.y);
      }
      path.reverse();
      return { path, cost: cell.c };
    }
    for (const d of DIRS) {
      const nx = cell.x + d.x;
      const ny = cell.y + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (isSolid(level.grid, nx, ny, level.barsOpen)) continue;
      const stepCost = 1 + (danger.has(nx + ',' + ny) ? 9 : 0);
      const nextCost = cell.c + stepCost;
      const key = nx + ',' + ny;
      if (cost.has(key) && cost.get(key) <= nextCost) continue;
      cost.set(key, nextCost);
      prev.set(key, cell);
      frontier.push({ x: nx, y: ny, c: nextCost });
    }
  }
  return null;
}

function autopilotInput(world) {
  const level = world.state.level;
  const player = level.player;
  const pc = { x: Math.floor(player.x), y: Math.floor(player.y) };
  const targets = [];
  for (const shard of level.shards) if (!shard.taken) targets.push(shard.cell);
  if (targets.length === 0) targets.push(level.exit.cell);
  if (level.oil < 30) {
    for (const flask of level.oils) if (!flask.taken) targets.unshift(flask.cell);
  }
  if (world.state.hearts < 3) {
    for (const heart of level.hearts) if (!heart.taken) targets.unshift(heart.cell);
  }
  if (level.lever && !level.lever.pulled) {
    const leverRoute = safePath(level, pc, level.lever.cell);
    if (leverRoute && leverRoute.path.length <= 7) targets.unshift(level.lever.cell);
  }
  let best = null;
  for (const target of targets) {
    const route = safePath(level, pc, target);
    if (route && (best === null || route.cost < best.cost)) best = route;
  }
  if (!best || best.path.length === 0) return { x: 0, y: 0 };
  const next = best.path[0];
  const tx = next.x + 0.5 - player.x;
  const ty = next.y + 0.5 - player.y;
  const len = Math.hypot(tx, ty) || 1;
  let ax = tx / len;
  let ay = ty / len;
  // Last-moment sidestep: a sentry within arm's reach pushes the pilot away.
  for (const sentry of level.sentries) {
    const dx = player.x - sentry.x;
    const dy = player.y - sentry.y;
    const d = Math.hypot(dx, dy);
    if (d < 1.3 && d > 0.01) {
      ax += (dx / d) * 1.1;
      ay += (dy / d) * 1.1;
    }
  }
  return { x: ax, y: ay };
}

function playSteps(world, maxSteps, stopWhen) {
  for (let i = 0; i < maxSteps; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (world.state.finished) break;
    if (stopWhen && stopWhen(world, events)) break;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Mid-Depth 2: two shards held, portals and the lever in play, two
    // sentries patrolling, the map well explored.
    playSteps(world, 60 * 300, (w, events) => (events & EVENT_CLEAR) !== 0 && w.state.levelIndex >= 1);
    playSteps(world, 60 * 300, (w) => w.state.levelIndex === 1 && w.state.level.shards.filter((s) => s.taken).length >= 2);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'deep') {
    // Depth 3 with the gate open: clear two depths, then gather every shard.
    playSteps(world, 60 * 900, (w, events) => (events & EVENT_CLEAR) !== 0 && w.state.levelIndex >= 2);
    playSteps(world, 60 * 600, (w) => w.state.levelIndex === 2 && w.state.level.exit.open);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    playSteps(world, 60 * 3600, null);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // start: title over a fresh Depth 1, a few seconds in so the maze is lit.
  playSteps(world, 60 * 4, null);
  return { screen: SCREEN_TITLE, best: 0 };
}
