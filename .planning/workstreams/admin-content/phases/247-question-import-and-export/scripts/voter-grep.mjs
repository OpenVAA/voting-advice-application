// Which voter-closure and admin-only client JS files of a production build contain each marker.
// The closure and the admin-only set are computed exactly as measure.mjs computes them.
// Usage: yarn workspace @openvaa/frontend build && node voter-grep.mjs apps/frontend '<marker>' ['<marker>' ...]
// Prints JSON: { "<marker>": { "voter": [files], "adminOnly": [files] }, ... }
import fs from 'node:fs';
import path from 'node:path';

const [root = 'apps/frontend', ...markers] = process.argv.slice(2);
if (!markers.length) {
  console.error('usage: node voter-grep.mjs <frontend-dir> <marker>...');
  process.exit(2);
}
const client = path.join(root, 'build/client');
const serverNodes = path.join(root, 'build/server/nodes');
const list = (src, name) => JSON.parse(src.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))?.[1] ?? '[]');
const nodes = fs.readdirSync(serverNodes).filter((f) => f.endsWith('.js')).map((f) => {
  const src = fs.readFileSync(path.join(serverNodes, f), 'utf8');
  return { index: Number(f.replace('.js', '')), src, imports: list(src, 'imports') };
});
// Node 0 is the root layout, node 1 the root error page; every other voter node names a (voters) route file.
const voter = nodes.filter((n) => n.index <= 1 || n.src.includes('(voters)'));
const admin = nodes.filter((n) => n.src.includes('pages/admin/'));
const startImports = JSON.parse(
  fs.readFileSync(path.join(root, 'build/server/manifest.js'), 'utf8').match(/client: \{[^}]*imports:(\[[^\]]*\])/)[1]
);
const voterJs = [...new Set([...startImports, ...voter.flatMap((n) => n.imports)])].sort();
const voterSet = new Set(voterJs);
const adminOnlyJs = [...new Set(admin.flatMap((n) => n.imports).filter((f) => !voterSet.has(f)))].sort();
const text = new Map();
const read = (f) => {
  if (!text.has(f)) text.set(f, fs.readFileSync(path.join(client, f), 'utf8'));
  return text.get(f);
};
const result = {};
for (const marker of markers) {
  result[marker] = {
    voter: voterJs.filter((f) => read(f).includes(marker)),
    adminOnly: adminOnlyJs.filter((f) => read(f).includes(marker))
  };
}
console.log(JSON.stringify(result, null, 1));
