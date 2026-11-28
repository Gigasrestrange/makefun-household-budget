// Larder hand-in program (Node 22, standard library only).
// 1. checks screenshots/ against the gate's rules (3 or 4 PNG or JPEG files, each within the size caps),
// 2. copies the static site (app/) and the screenshots into the output folder,
// 3. writes dossier.json with the kit's unchanged library and warns when the source no longer fits
//    whole inside the dossier text, since the judge's outline is made from that text.
// Output folder: /output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere. Warnings go to stderr only, so
// two runs always write the same bytes.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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

/** The screenshot rules of the gate's "screenshots" row. */
const SHOTS = { min: 3, max: GATE_CAPS.screenshots.max, maxBytes: GATE_CAPS.screenshots.max_bytes, longSideMax: 1280, shortSideMin: 360 };

/** Width and height read from a PNG header or a JPEG frame marker; null when the bytes are neither. */
function imageSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < bytes.length && bytes[at] === 0xff; at += 2 + bytes.readUInt16BE(at + 2)) {
    const marker = bytes[at + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
  }
  return null;
}

/** Every way screenshots/ breaks the gate's rules, in words; an empty list when it is fine. */
function screenshotProblems(folder: string): string[] {
  if (!existsSync(folder)) return ['screenshots/ is missing'];
  const names = readdirSync(folder).filter((name) => !name.startsWith('.') && statSync(join(folder, name)).isFile()).sort();
  const problems: string[] = [];
  if (names.length < SHOTS.min || names.length > SHOTS.max) problems.push(`screenshots/ holds ${names.length} images; the gate wants ${SHOTS.min} to ${SHOTS.max}`);
  for (const name of names) {
    const bytes = readFileSync(join(folder, name));
    const size = imageSize(bytes);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`${name}: use letters, digits and . _ - only`);
    if (bytes.length > SHOTS.maxBytes) problems.push(`${name}: ${bytes.length} bytes is over the ${SHOTS.maxBytes}-byte cap`);
    if (!size) problems.push(`${name}: not a PNG or JPEG`);
    else if (Math.max(size.width, size.height) > SHOTS.longSideMax || Math.min(size.width, size.height) < SHOTS.shortSideMin)
      problems.push(`${name}: ${size.width}x${size.height}; the long side may be at most ${SHOTS.longSideMax} and the short side at least ${SHOTS.shortSideMin}`);
  }
  return problems;
}

/** Replace output/<name> with a fresh copy of <repo>/<name>, so a second run writes the same bytes. */
function handInFolder(name: string): void {
  const from = resolve(repoRoot, name);
  const to = resolve(outputDir, name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

/** The app's own source files as the dossier counts them: html, js, mjs, css and json outside vendor/ and *.min.*. */
function sourceFiles(folder: string, prefix = ''): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = prefix + entry.name;
    if (entry.isDirectory()) return entry.name === 'vendor' ? [] : sourceFiles(join(folder, entry.name), path + '/');
    return /\.(html|js|mjs|css|json)$/.test(entry.name) && !/\.min\.(js|mjs|css)$/.test(entry.name) ? [path] : [];
  });
}

/** Warn (never fail) when the dossier text is cut or close to it: a cut text gives the judge a cut outline. */
function warnIfOutlineCut(dossier: Uint8Array): void {
  const text: string = JSON.parse(Buffer.from(dossier).toString('utf8')).text ?? '';
  const textBytes = Buffer.byteLength(text, 'utf8');
  const shown = text.split('\n').filter((line) => line.startsWith('### app/')).length;
  const sources = sourceFiles(resolve(repoRoot, 'app'));
  const sourceBytes = sources.reduce((sum, path) => sum + statSync(resolve(repoRoot, 'app', path)).size, 0);
  const headroom = GATE_CAPS.text_max_bytes - textBytes;
  if (shown < sources.length || sourceBytes > GATE_CAPS.text_max_bytes)
    console.warn(`WARNING: the dossier text is cut: ${shown} of ${sources.length} source files are shown (${sourceBytes} source bytes, cap ${GATE_CAPS.text_max_bytes}). Trim the source so the outline stays whole.`);
  else if (headroom < 4096) console.warn(`WARNING: only ${headroom} bytes of dossier text are left before the outline is cut.`);
  else console.error(`dossier text: ${textBytes} of ${GATE_CAPS.text_max_bytes} bytes, all ${sources.length} source files shown whole.`);
}

const problems = screenshotProblems(resolve(repoRoot, 'screenshots'));
if (problems.length) throw new Error('screenshots/ would fail the gate:\n  ' + problems.join('\n  '));

mkdirSync(outputDir, { recursive: true });
handInFolder('app');
handInFolder('screenshots');
const dossier = buildDossier(outputDir, GATE_CAPS);
writeFileSync(resolve(outputDir, 'dossier.json'), dossier);
warnIfOutlineCut(dossier);
