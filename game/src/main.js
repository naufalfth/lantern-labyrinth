// Lantern Labyrinth boot: fixed-step simulation, screen state, sound hooks,
// best-score storage, and the ?shot= screenshot scenes.
import { STEP } from './config.js';
import { hashSeed } from './random.js';
import { EVENT_CLEAR, EVENT_GATE, EVENT_HURT, EVENT_OVER, EVENT_PICKUP, EVENT_SHARD, createWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { createInput } from './input.js';
import { sound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam ? hashSeed('lantern-' + seedParam) : (Date.now() % 2147483647);
const shotName = params.get('shot');

const renderer = createRenderer(canvas);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let difficultyIndex = 1;
let world = createWorld(seed, difficultyIndex);
let screen = SCREEN_TITLE;
let best = Number(window.localStorage.getItem('lantern-labyrinth-best') || 0);

if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  best = Math.max(best, staged.best);
  renderer.resetCamera();
}

const input = createInput(canvas);

function announce(text) {
  if (status) status.textContent = text;
}

function startRun() {
  world = createWorld(seed, difficultyIndex);
  screen = SCREEN_PLAY;
  renderer.resetCamera();
  sound.unlock();
  announce('Depth 1. Find 3 Ember Shards to open the Exit Gate.');
}

function handleEvents(events) {
  if (events & EVENT_PICKUP) sound.pickup();
  if (events & EVENT_SHARD) sound.shard();
  if (events & EVENT_GATE) sound.gate();
  if (events & EVENT_HURT) sound.hurt();
  if (events & EVENT_CLEAR) {
    sound.clear();
    renderer.resetCamera();
    announce('Depth cleared. Depth ' + (world.state.levelIndex + 1) + ': ' + world.state.level.spec.name);
  }
  if (events & EVENT_OVER) {
    sound.over(world.state.won);
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      window.localStorage.setItem('lantern-labyrinth-best', String(best));
    }
    announce(world.state.won ? 'You lit the Hollow. Final score ' + world.state.score : 'The flame goes out. Score ' + world.state.score);
  }
}

let accumulator = 0;
let last = performance.now();
let clock = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += elapsed;

  if (!shotName) {
    if (screen === SCREEN_TITLE) {
      if (input.wasPressed('1')) difficultyIndex = 0;
      if (input.wasPressed('2')) difficultyIndex = 1;
      if (input.wasPressed('3')) difficultyIndex = 2;
      if (input.wasPressed('1') || input.wasPressed('2') || input.wasPressed('3')) {
        world = createWorld(seed, difficultyIndex);
        renderer.resetCamera();
      }
      if (input.wasPressed('enter') || input.wasPressed(' ') || input.wasPressed('tap')) startRun();
    } else if (screen === SCREEN_PLAY) {
      if (input.wasPressed('p') || input.wasPressed('escape')) screen = SCREEN_PAUSE;
      if (input.wasPressed('r')) startRun();
      if (input.wasPressed('m')) sound.toggleMute();
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const events = world.step(STEP, input.direction());
        handleEvents(events);
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else if (screen === SCREEN_PAUSE) {
      if (input.wasPressed('p') || input.wasPressed('escape') || input.wasPressed('enter')) screen = SCREEN_PLAY;
      if (input.wasPressed('r')) startRun();
    } else if (screen === SCREEN_OVER) {
      if (input.wasPressed('enter') || input.wasPressed('tap')) startRun();
    }
  }

  renderer.draw(world.state, screen, best, clock);
  input.endFrame();
  window.requestAnimationFrame(frame);
}

window.requestAnimationFrame(frame);
