// main.ts — the hand-in program for LETTERFALL (Node 22, standard library only).
//
// What it does, in order:
//   1. copies game/ (the static game) and screenshots/ (3 JPEGs) from beside
//      this file into the output directory;
//   2. asks the vendored make.fun dossier library (vendor/makefun-game.ts,
//      unchanged from the kit) to write /output/dossier.json from those two;
//   3. if the library refuses, prints every cap or rule it can see broken
//      and exits non-zero, so a bad entry is caught locally, not at grading.
//
// The grader runs this in a fresh container with no network, a read-only
// copy of the repository and a writable /output, within 10 seconds.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// Where this file lives, and where the hand-in goes.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit's reference gate.json states them:
// the dossier text stays under 160 KiB, at most 4 screenshots of 256 KiB,
// game/ under 993 entries and 48 MiB, no path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  // screenshots: at most 4, each at most 256 KiB
  screenshots: { max: 4, max_bytes: 262144 },
  // game/: at most 993 files and directories, 48 MiB in all
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Count the plain files under a tree (directories excluded from the byte sum).
function treeTotals(dir: string): { entries: number; bytes: number; indexBytes: number } {
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel === '' ? dir : join(dir, rel);
    let listing: ReturnType<typeof readdirSync>;
    try {
      listing = readdirSync(abs, { withFileTypes: true });
    } catch {
      return { entries: -1, bytes: -1, indexBytes: -1 };
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      const st = lstatSync(join(dir, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        bytes += st.size;
        if (path === 'index.html') indexBytes = st.size;
      }
    }
  }
  return { entries, bytes, indexBytes };
}

// Every refusal the dossier library could make of this entry, as plain lines.
function findRefusals(): string[] {
  const found: string[] = [];
  const gameDir = join(outDir, 'game');
  const shotsDir = join(outDir, 'screenshots');
  if (!isDir(gameDir)) {
    found.push('game/ is missing or not a directory (it holds the static game, index.html at its root)');
  } else {
    const totals = treeTotals(gameDir);
    if (totals.entries > caps.game_max_files) {
      found.push(`game/ has ${totals.entries} files and directories (max ${caps.game_max_files})`);
    }
    if (totals.bytes > caps.game_max_bytes) {
      found.push(`game/'s files come to ${totals.bytes} bytes (max ${caps.game_max_bytes})`);
    }
    if (totals.indexBytes === -1) found.push('game/index.html is missing (the page a browser opens)');
    else if (totals.indexBytes > 1048576) found.push(`game/index.html is ${totals.indexBytes} bytes (max 1048576)`);
  }
  if (!isDir(shotsDir)) {
    found.push('screenshots/ is missing or not a directory (it holds 3 or 4 JPEGs, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('screenshots/ holds no image');
    if (shots.length > caps.screenshots.max) {
      found.push(`screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    }
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) {
        found.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
      }
    }
  }
  return found;
}

function die(message: string): never {
  const refusals = findRefusals();
  const lines = [
    'main.ts: no dossier.json written: buildDossier refuses this entry',
    ...refusals.map((r) => `  ${r}`),
    `(buildDossier stopped at: ${message})`,
  ];
  console.error(refusals.length > 0 ? lines.join('\n') : `main.ts: no dossier.json written: ${message}`);
  process.exit(1);
}

// ---- hand the entry in ----
mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) die(err.message);
  throw err;
}

console.log(`main.ts: dossier written to ${join(outDir, 'dossier.json')}`);
