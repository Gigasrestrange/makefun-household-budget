// Larder hand-in program (Node 22, standard library only).
// Copies the static site (app/) and its screenshots into the output folder, then writes dossier.json
// with the kit's unchanged library. Output folder: /output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

/** The gate's limits for this bounty, as RULES.txt states them. */
const GATE_CAPS = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  app_max_files: 993,
  app_max_bytes: 16 * 1024 * 1024,
};

/** Replace output/<name> with a fresh copy of <repo>/<name>, so a second run writes the same bytes. */
function handInFolder(name: string): void {
  const from = resolve(repoRoot, name);
  const to = resolve(outputDir, name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
handInFolder('app');
handInFolder('screenshots');
writeFileSync(resolve(outputDir, 'dossier.json'), buildDossier(outputDir, GATE_CAPS));
