// Labyrinth generation: recursive backtracker on an odd grid, then braiding
// (knocking through some extra walls) so routes loop instead of dead-ending
// everywhere. Also owns grid queries: walls, BFS distances and BFS paths.
import { shuffled } from './random.js';

export const WALL = 1;
export const FLOOR = 0;
export const BARS = 2; // barred gate cell: solid until the lever is pulled

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function generateMaze(rng, cols, rows, braidShare = 0.14) {
  const grid = [];
  for (let y = 0; y < rows; y += 1) grid.push(new Array(cols).fill(WALL));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cell.x + d.x * 2;
      const ny = cell.y + d.y * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL) {
        options.push({ x: nx, y: ny, wx: cell.x + d.x, wy: cell.y + d.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    grid[next.wy][next.wx] = FLOOR;
    grid[next.y][next.x] = FLOOR;
    stack.push({ x: next.x, y: next.y });
  }
  // Braid: open a share of interior walls that join two floors, making loops.
  const candidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (grid[y][x] !== WALL) continue;
      const horiz = grid[y][x - 1] === FLOOR && grid[y][x + 1] === FLOOR;
      const vert = grid[y - 1][x] === FLOOR && grid[y + 1][x] === FLOOR;
      if (horiz !== vert) candidates.push({ x, y });
    }
  }
  const toOpen = Math.floor(candidates.length * braidShare);
  const chosen = shuffled(rng, candidates).slice(0, toOpen);
  for (const c of chosen) grid[c.y][c.x] = FLOOR;
  return grid;
}

export function isSolid(grid, x, y, barsOpen) {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return true;
  const cell = grid[y][x];
  if (cell === WALL) return true;
  if (cell === BARS && !barsOpen) return true;
  return false;
}

export function floorCells(grid) {
  const cells = [];
  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < grid[y].length; x += 1) {
      if (grid[y][x] === FLOOR) cells.push({ x, y });
    }
  }
  return cells;
}

// Breadth-first distances from a start cell; unreachable cells stay Infinity.
export function bfsDistances(grid, start, barsOpen) {
  const rows = grid.length;
  const cols = grid[0].length;
  const dist = [];
  for (let y = 0; y < rows; y += 1) dist.push(new Array(cols).fill(Infinity));
  const queue = [start];
  dist[start.y][start.x] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const d of DIRS) {
      const nx = cell.x + d.x;
      const ny = cell.y + d.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist[ny][nx] !== Infinity) continue;
      if (isSolid(grid, nx, ny, barsOpen)) continue;
      dist[ny][nx] = dist[cell.y][cell.x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// One shortest path (list of cells after start, goal last) or null.
export function bfsPath(grid, start, goal, barsOpen) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const rows = grid.length;
  const cols = grid[0].length;
  const prev = new Map();
  const seen = new Set([start.x + ',' + start.y]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const d of DIRS) {
      const nx = cell.x + d.x;
      const ny = cell.y + d.y;
      const key = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (seen.has(key)) continue;
      if (isSolid(grid, nx, ny, barsOpen)) continue;
      seen.add(key);
      prev.set(key, cell);
      if (nx === goal.x && ny === goal.y) {
        const path = [];
        let cur = { x: nx, y: ny };
        while (!(cur.x === start.x && cur.y === start.y)) {
          path.push(cur);
          cur = prev.get(cur.x + ',' + cur.y);
        }
        path.reverse();
        return path;
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}
