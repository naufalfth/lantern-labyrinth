// Lantern Labyrinth hand-in (Node 22, standard library only).
// The game itself is the static site under game/ — plain HTML, CSS and ES
// modules with no library and no network request, so a desktop browser plays
// it offline. This program copies game/ and screenshots/ into the output
// directory and writes dossier.json there with the vendored make.fun library;
// the dossier is the summary the judge reads.
//
// Play locally with `node serve.ts` (http://localhost:8080).
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: at most 4 screenshots of 256 KiB, a bounded game tree,
// and a text budget for the dossier's source outline.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  if (existsSync(source)) cpSync(source, target, { recursive: true });
}

copyInto(join(here, 'game'), join(out, 'game'));
copyInto(join(here, 'screenshots'), join(out, 'screenshots'));

// Fail loudly here, not in the grader, when the hand-in is incomplete.
if (!existsSync(join(out, 'game', 'index.html'))) {
  console.error('hand-in incomplete: game/index.html is missing');
  process.exitCode = 1;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots'))
    .filter((name) => !name.startsWith('.'))
    .sort();
  console.log('Lantern Labyrinth handed in: game/ + ' + shots.length + ' screenshot(s) (' + shots.join(', ') + ') + dossier.json');
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
