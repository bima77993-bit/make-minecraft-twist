// Skyflip Isles hand-in program (Node 22+, standard library only).
//
//   locally:  MAKEFUN_OUTPUT_DIR=out node main.ts
//   grader:   node main.ts            (writes to /output)
//
// It copies the playable static game and its four real screenshots into the
// output directory, then writes dossier.json with the kit's makefun-game library
// unchanged. The game itself is already static: game/index.html loads ES modules
// and a vendored three.js and never asks the network for anything.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');

if (!existsSync(join(gameDir, 'index.html'))) {
  console.error('game/index.html is missing: there is nothing to hand in.');
  process.exit(1);
}

mkdirSync(output, { recursive: true });

// Clear only the two directories this program owns, so a file retired from the
// entry cannot linger in the output and keep the dossier out of step.
for (const owned of ['game', 'screenshots']) {
  rmSync(join(output, owned), { recursive: true, force: true });
}
cpSync(gameDir, join(output, 'game'), { recursive: true });
if (existsSync(shotsDir)) {
  cpSync(shotsDir, join(output, 'screenshots'), { recursive: true });
}

// The same caps the scorer applies. Passing them here means this program refuses
// exactly what the gate would refuse, instead of writing a dossier that fails.
const dossier = buildDossier(output, {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
});

writeFileSync(join(output, 'dossier.json'), dossier);
console.log(`dossier written: ${join(output, 'dossier.json')} (${dossier.length} bytes)`);
