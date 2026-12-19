// main.ts — hands Tidewing Express in. Node 22, standard library only: copy game/ and screenshots/
// into the output directory, then write the dossier bytes buildDossier produces, unmodified.
//   MAKEFUN_OUTPUT_DIR=out node main.ts      (the grader uses /output)

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('./', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// replace the target tree wholesale so two runs into the same directory cannot differ
function copyTree(name: string): void {
  const source = join(repo, name);
  if (!existsSync(source)) throw new Error(name + '/ is missing from the repository');
  const target = join(outDir, name);
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true, dereference: false });
}

mkdirSync(outDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('Tidewing Express handed in to ' + outDir + ' (dossier ' + dossier.byteLength + ' bytes)');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('dossier refused: ' + err.message);
  process.exitCode = 1;
}
