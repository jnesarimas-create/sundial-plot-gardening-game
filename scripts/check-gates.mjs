// SUNDIAL PLOT — scripts/check-gates.mjs
// Local verification of the 5 harness gates for a built entry directory
// (the output of `node main.ts`, default out/):
//   1. game_files     — plain files, <=993 entries, <=48 MiB, index.html <=1 MiB
//   2. references     — every ref is a data: URI or a file inside game/
//   3. screenshots   — 3–4 PNG/JPEG, each <=256 KiB, long side <=1280,
//                      short side >=480
//   4. dossier_matches — dossier.json is byte-for-byte what buildDossier
//                      writes from the same directory
//   5. js_parses      — every .js/.mjs parses as an ES module
//
// Usage: node scripts/check-gates.mjs [outDir]
// Exits 0 when all 5 pass, 1 otherwise. Prints one line per gate.

import { readdirSync, lstatSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const outDir = resolve(process.argv[2] || join(root, 'out'));
// The vendor library is TypeScript; Node 22.18+ strips types on ESM import.
const vendor = await import(join(root, 'vendor', 'makefun-game.ts'));

const results = [];
function gate(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

// --- 1. game_files -----------------------------------------------------------
{
  const gameDir = join(outDir, 'game');
  let entries = 0; let bytes = 0; const problems = [];
  const stack = [gameDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      entries += 1;
      const p = join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) bytes += lstatSync(p).size;
      else problems.push(`${p} is not a plain file`);
      if (Buffer.byteLength(p.slice(gameDir.length + 1)) > 1000) problems.push(`path over 1000 bytes: ${p}`);
    }
  }
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) problems.push('game/index.html missing');
  else if (lstatSync(index).size > 1024 * 1024) problems.push('game/index.html over 1 MiB');
  if (entries > 993) problems.push(`${entries} entries (max 993)`);
  if (bytes > 48 * 1024 * 1024) problems.push(`${bytes} bytes (max 48 MiB)`);
  gate('game_files', problems.length === 0, `${entries} entries, ${bytes} bytes${problems.length ? `; ${problems.join('; ')}` : ''}`);
}

// --- 2. references ------------------------------------------------------------
{
  const gameDir = join(outDir, 'game');
  const problems = [];
  const files = [];
  const stack = [gameDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      const p = join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) files.push(p);
    }
  }
  const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
  const facts = vendor.htmlFacts(html);
  const external = (ref) => {
    if (!ref) return false;
    if (ref.startsWith('data:')) return false;
    if (/^(https?:|ftp:|mailto:|tel:|\/\/)/i.test(ref)) return true;
    return false;
  };
  for (const s of facts.scripts || []) if (external(s.src)) problems.push(`script src ${s.src}`);
  for (const l of facts.links || []) if (external(l.href)) problems.push(`link href ${l.href}`);
  for (const r of facts.resources || []) if (external(r.src || r.href)) problems.push(`resource ${r.src || r.href}`);
  // Static imports in every reachable .js/.mjs.
  for (const f of files.filter((x) => x.endsWith('.js') || x.endsWith('.mjs'))) {
    const src = readFileSync(f, 'utf8');
    for (const spec of vendor.sourceImports(src)) {
      if (spec.startsWith('node:') || spec.startsWith('data:')) continue;
      if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('/')) {
        problems.push(`${f.slice(gameDir.length + 1)}: bare specifier ${spec}`);
      }
      const resolved = vendor.resolveGamePath(spec, f.slice(gameDir.length + 1));
      if (resolved === null && !spec.startsWith('data:')) problems.push(`${f.slice(gameDir.length + 1)}: unresolved ${spec}`);
    }
    if (/fetch\s*\(|XMLHttpRequest|new\s+WebSocket|import\s*\(\s*['"]https?:/.test(src)) {
      problems.push(`${f.slice(gameDir.length + 1)}: network call pattern`);
    }
  }
  // No remote URLs anywhere in game text files.
  for (const f of files.filter((x) => /\.(html|js|mjs|css|json)$/.test(x))) {
    const src = readFileSync(f, 'utf8');
    const m = src.match(/https?:\/\/[^\s"'`)]+/g);
    if (m) problems.push(`${f.slice(gameDir.length + 1)}: URL ${m[0]}`);
  }
  gate('references', problems.length === 0, problems.length ? problems.slice(0, 5).join('; ') : 'all refs local, no network calls');
}

// --- 3. screenshots ------------------------------------------------------------
{
  const shotsDir = join(outDir, 'screenshots');
  const problems = [];
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort() : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`${shots.length} screenshots (need 3–4)`);
  const dims = [];
  for (const name of shots) {
    const p = join(shotsDir, name);
    const size = lstatSync(p).size;
    if (size > 262144) problems.push(`${name} is ${size} bytes (max 256 KiB)`);
    const b = readFileSync(p);
    let w = 0; let h = 0;
    if (b[0] === 0x89 && b[1] === 0x50) { w = b.readUInt32BE(16); h = b.readUInt32BE(20); }
    else if (b[0] === 0xff && b[1] === 0xd8) {
      let off = 2;
      while (off < b.length - 9) {
        if (b[off] !== 0xff) { off += 1; continue; }
        const marker = b[off + 1];
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          h = b.readUInt16BE(off + 5); w = b.readUInt16BE(off + 7); break;
        }
        off += 2 + b.readUInt16BE(off + 2);
      }
    } else problems.push(`${name} is neither PNG nor JPEG`);
    dims.push(`${name} ${w}x${h}`);
    if (w && (Math.max(w, h) > 1280 || Math.min(w, h) < 480)) problems.push(`${name} is ${w}x${h} (long side <=1280, short side >=480)`);
  }
  gate('screenshots', problems.length === 0, dims.join(', ') + (problems.length ? `; ${problems.join('; ')}` : ''));
}

// --- 4. dossier_matches ---------------------------------------------------------
{
  const caps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  let detail = '';
  let ok = false;
  try {
    const rebuilt = vendor.buildDossier(outDir, caps);
    const onDisk = readFileSync(join(outDir, 'dossier.json'));
    ok = Buffer.compare(Buffer.from(rebuilt), onDisk) === 0;
    const dossier = JSON.parse(onDisk.toString('utf8'));
    detail = `dossier.json ${onDisk.length} bytes, text ${dossier.text.length} chars (cap 163840), ${dossier.images.length} images${ok ? ', byte-identical' : ', MISMATCH vs rebuild'}`;
    if (dossier.text.length > 163840) ok = false;
  } catch (err) {
    detail = `buildDossier refused: ${err.message}`;
  }
  gate('dossier_matches', ok, detail);
}

// --- 5. js_parses ---------------------------------------------------------------
{
  const gameDir = join(outDir, 'game');
  const problems = [];
  const jsFiles = [];
  const stack = [gameDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      const p = join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile() && (p.endsWith('.js') || p.endsWith('.mjs'))) jsFiles.push(p);
    }
  }
  for (const f of jsFiles) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (err) {
      problems.push(`${f.slice(gameDir.length + 1)}: ${(err.stderr || err.message).toString().split('\n')[0]}`);
    }
  }
  gate('js_parses', problems.length === 0, `${jsFiles.length} files parse as ES modules${problems.length ? `; ${problems.join('; ')}` : ''}`);
}

const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 ? 'ALL 5 GATES PASS' : `${failed.length} GATE(S) FAILED`);
process.exit(failed.length === 0 ? 0 : 1);
