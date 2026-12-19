// Run after pnpm build:web. Only deploy the new directory this script prints.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOC_ENTRIES } from '../src/docs-index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const tmp = join(root, '.tmp-studio', 'vercel-builds');
mkdirSync(tmp, { recursive: true });
const out = join(mkdtempSync(join(tmp, 'release-')), 'agent-fighter');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const authVersion = JSON.parse(readFileSync(join(root, 'node_modules/better-auth/package.json'), 'utf8')).version;

function copy(from, to) {
  const src = join(root, from);
  const dst = resolve(out, to);
  if (dst !== out && !dst.startsWith(out + sep)) throw new Error('Invalid output path');
  mkdirSync(join(dst, '..'), { recursive: true });
  cpSync(src, dst, { recursive: true, filter(file) {
    const rel = relative(root, file).split(sep).join('/');
    if (/(^|\/)(?:data|node_modules|raw|private|\.git|\.env[^/]*|\.afl-token|champion\.mjs)(\/|$)/i.test(rel)) return false;
    return !/\.(?:map|log|jsonl|key|pem|zip)$/.test(rel);
  } });
}

copy('deploy/vercel', '.');
copy('web/dist', 'public');
copy('web/assets/v', 'public/assets/v');
copy('web/assets/manifest.json', 'public/assets/manifest.json');
copy('web/assets/sprites.json', 'public/assets/sprites.json');
copy('web/assets/manifest.json', 'web/assets/manifest.json');
copy('web/sfx', 'public/sfx');
for (const dir of ['examples', 'skills/afl-league', 'sdk']) {
  copy(dir, dir);
  copy(dir, 'public/' + dir);
}
for (const doc of new Set([...DOC_ENTRIES.map(d => d.path), 'docs/challenge.md', 'docs/audio-assets.md'])) {
  if (!doc.startsWith('docs/')) continue;
  copy(doc, doc);
  copy(doc, 'public/' + doc);
}

// Follow static imports from the public service only. No database or account
// entry point and no runtime-generated league files are copied.
const visited = new Set();
function stageImports(file) {
  if (visited.has(file)) return;
  visited.add(file);
  for (const match of readFileSync(file, 'utf8').matchAll(/\bfrom\s+['"](\.{1,2}\/[^'"]+\.js)['"]/g)) {
    const target = resolve(file, '..', match[1]);
    if (!target.startsWith(join(out, 'src') + sep)) throw new Error('Unexpected module ' + match[1]);
    const name = relative(out, target);
    copy(name, name);
    stageImports(target);
  }
}
stageImports(join(out, 'api', 'arena.js'));
writeFileSync(join(out, 'package.json'), JSON.stringify({
  name: 'agent-fighter', version, type: 'module', private: true,
  engines: { node: '24.x' }, dependencies: { 'better-auth': authVersion },
}, null, 2) + '\n');
if (!readdirSync(join(out, 'public')).includes('index.html')) throw new Error('Build the frontend first');
console.log(out);
