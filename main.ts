// Skyflip Isles — hand-in program (Node 22+, standard library only).
//
//   locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   grader:   node main.ts            (writes to /output)
//
// The game is already plain static files, so handing it in is a copy of game/
// and screenshots/ plus a dossier. `buildDossier` is the kit's own library and
// is used unchanged; the caps below are the ones the gate applies, so this
// program refuses the same input the gate would refuse instead of writing a
// dossier that cannot pass.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME_DIR = join(ROOT, 'game');
const SHOTS_DIR = join(ROOT, 'screenshots');

if (!existsSync(join(GAME_DIR, 'index.html'))) {
  console.error('game/index.html is missing: there is nothing to hand in.');
  process.exit(1);
}

mkdirSync(OUTPUT_DIR, { recursive: true });

// Remove only the two directories this program owns, so a file retired from the
// entry cannot linger in the output and put the dossier out of step.
for (const owned of ['game', 'screenshots']) {
  rmSync(join(OUTPUT_DIR, owned), { recursive: true, force: true });
}

cpSync(GAME_DIR, join(OUTPUT_DIR, 'game'), { recursive: true });
if (existsSync(SHOTS_DIR)) {
  cpSync(SHOTS_DIR, join(OUTPUT_DIR, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(OUTPUT_DIR, {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
});

writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
console.log(`dossier written: ${join(OUTPUT_DIR, 'dossier.json')} (${dossier.length} bytes)`);
console.log(`game and ${existsSync(SHOTS_DIR) ? 'screenshots' : 'no screenshots'} copied to ${OUTPUT_DIR}`);
