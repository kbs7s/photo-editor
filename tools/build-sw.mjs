// Regenerates the precache list and version hash in service-worker.js.
// Run after changing any app file:  node tools/build-sw.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname;
const INCLUDE = ['index.html', 'manifest.json', 'css', 'js', 'workers', 'assets'];
const files = [];
const walk = (p) => {
  const s = statSync(p);
  if (s.isDirectory()) readdirSync(p).sort().forEach((f) => walk(join(p, f)));
  else if (!/\.(md|txt)$/i.test(p)) files.push(relative(root, p).split('\\').join('/'));
};
INCLUDE.forEach((f) => walk(join(root, f)));

const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 10);

const swPath = join(root, 'service-worker.js');
let sw = readFileSync(swPath, 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
sw = sw.replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = [\n  './',\n${files.map((f) => `  './${f}',`).join('\n')}\n];`);
writeFileSync(swPath, sw);
console.log(`service-worker.js: version ${version}, ${files.length + 1} files`);
