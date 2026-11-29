// Skyflip Isles — hand-in program (Node 22+, standard library only).
//
//   locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   grader:   node main.ts            (writes to /output)
//
// The game is plain static files, so handing it in is a copy of game/ and
// screenshots/ plus a dossier. `buildDossier` is the kit's own library and is
// used unchanged; the caps below match the gate, so this program refuses the
// same input instead of writing a dossier that cannot pass.
//
// The only unusual edge is the vendored three.js build: it is one large file
// and carries its own MIT header, so no separate licence file is copied with
// it. Nothing here downloads anything.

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

if (!existsSync(SHOTS_DIR)) {
  console.error('screenshots/ is missing: the entry needs at least a cover render.');
  process.exit(1);
}

mkdirSync(OUTPUT_DIR, { recursive: true });

// Remove only the two directories this program owns, so a retired file cannot
// linger in the output and put the dossier out of step with the source.
for (const owned of ['game', 'screenshots']) {
  rmSync(join(OUTPUT_DIR, owned), { recursive: true, force: true });
}

cpSync(GAME_DIR, join(OUTPUT_DIR, 'game'), { recursive: true });
cpSync(SHOTS_DIR, join(OUTPUT_DIR, 'screenshots'), { recursive: true });

const dossier = buildDossier(OUTPUT_DIR, {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
});

writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
console.log(`dossier written: ${join(OUTPUT_DIR, 'dossier.json')} (${dossier.length} bytes)`);
console.log(`game and screenshots copied to ${OUTPUT_DIR}`);
