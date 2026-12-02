// SUNDIAL PLOT — main.ts (Node 22, standard library only)
// The entry program: copies game/ and screenshots/ from beside this file to
// /output (or $MAKEFUN_OUTPUT_DIR) and writes /output/dossier.json with the
// vendored make.fun library. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readFileSync, lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const bytes = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), bytes);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(refusalReport(out, caps));
  process.exitCode = 1;
  process.exit(1);
}

// Summary for the local run: dossier size, text length, screenshots.
const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8')) as {
  schema: string; text: string; images: { name: string; sha256: string }[];
};
const shotsDir = join(out, 'screenshots');
const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
console.log(`dossier.json: ${lstatSync(join(out, 'dossier.json')).size} bytes, schema ${dossier.schema}`);
console.log(`dossier text: ${dossier.text.length} chars (cap 163840), images: ${dossier.images.length}`);
for (const name of shots) {
  const size = lstatSync(join(shotsDir, name)).size;
  console.log(`screenshot: ${name} ${size} bytes`);
}

// Every refusal buildDossier would make of `dir` under `caps`, one line
// each. Reads only directory listings and each screenshot's first 8 bytes.
function refusalReport(dir: string, caps: DossierCaps): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const countEntries = (d: string): { files: number; dirs: number; bytes: number } => {
    let files = 0; let dirs = 0; let bytes = 0;
    const stack = [d];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const e of readdirSync(cur, { withFileTypes: true })) {
        const p = join(cur, e.name);
        if (e.isDirectory()) { dirs += 1; stack.push(p); }
        else if (e.isFile()) { files += 1; bytes += lstatSync(p).size; }
        else found.push(`dossier: game/${p.slice(gameDir.length + 1)} is a link or special file`);
      }
    }
    return { files, dirs, bytes };
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else {
    const t = countEntries(gameDir);
    if (t.files + t.dirs > 993) found.push(`dossier cap: game/ has ${t.files + t.dirs} entries (max 993)`);
    if (t.bytes > 50331648) found.push(`dossier cap: game/ is ${t.bytes} bytes (max 50331648)`);
    if (!existsSync(join(gameDir, 'index.html'))) found.push('dossier: game/index.html is missing');
  }
  const shotsD = join(dir, 'screenshots');
  if (!existsSync(shotsD)) found.push('dossier: screenshots/ is missing');
  else {
    const shots = readdirSync(shotsD).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const p = join(shotsD, name);
      if (lstatSync(p).size > 262144) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
      const head = readFileSync(p).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found.length === 0 ? 'main.ts: (no further refusals found locally)' : found.map((l) => `  ${l}`).join('\n');
}
