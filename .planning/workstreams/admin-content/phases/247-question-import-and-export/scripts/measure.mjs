// Voter-chunk and app.css baseline from a production build.
// Usage: yarn workspace @openvaa/frontend build && node measure.mjs apps/frontend
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.argv[2] ?? 'apps/frontend';
const client = path.join(root, 'build/client');
const serverNodes = path.join(root, 'build/server/nodes');
const list = (src, name) => JSON.parse(src.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))?.[1] ?? '[]');
const size = (f) => {
  const b = fs.readFileSync(path.join(client, f));
  return { raw: b.length, gzip: zlib.gzipSync(b, { level: 9 }).length, text: b.toString('utf8') };
};
const nodes = fs.readdirSync(serverNodes).filter((f) => f.endsWith('.js')).map((f) => {
  const src = fs.readFileSync(path.join(serverNodes, f), 'utf8');
  return { index: Number(f.replace('.js', '')), src, imports: list(src, 'imports'), stylesheets: list(src, 'stylesheets') };
});
// Node 0 is the root layout, node 1 the root error page; every other voter node names a (voters) route file.
const voter = nodes.filter((n) => n.index <= 1 || n.src.includes('(voters)'));
const admin = nodes.filter((n) => n.src.includes('pages/admin/'));
const startImports = JSON.parse(
  fs.readFileSync(path.join(root, 'build/server/manifest.js'), 'utf8').match(/client: \{[^}]*imports:(\[[^\]]*\])/)[1]
);
const sum = (files) => {
  let raw = 0, gzip = 0, bits = 0;
  const rows = [...files].map((f) => { const s = size(f); raw += s.raw; gzip += s.gzip; if (s.text.includes('bits-ui')) bits++; return { f, raw: s.raw, gzip: s.gzip }; });
  rows.sort((a, b) => b.raw - a.raw);
  return { files: rows.length, raw, gzip, bitsUiFiles: bits, largest: rows.slice(0, 5) };
};
const voterJs = new Set([...startImports, ...voter.flatMap((n) => n.imports)]);
const adminOnlyJs = new Set(admin.flatMap((n) => n.imports).filter((f) => !voterJs.has(f)));
const appCss = nodes.find((n) => n.index === 0).stylesheets;
const allCss = fs.readdirSync(path.join(client, '_app/immutable/assets')).filter((f) => f.endsWith('.css')).map((f) => `_app/immutable/assets/${f}`);
const allJs = fs.readdirSync(path.join(client, '_app/immutable'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `_app/immutable/${f}`);
console.log(JSON.stringify({
  nodes: nodes.length, voterNodes: voter.length, adminNodes: admin.length,
  voterJs: sum(voterJs), adminOnlyJs: { ...sum(adminOnlyJs), largest: undefined },
  appCss: sum(appCss), allClientCss: { ...sum(allCss), largest: undefined },
  allClientJs: { ...sum(allJs), largest: undefined }
}, null, 1));
