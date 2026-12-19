// Compare three production builds of the frontend: A (pre-phase), B (pre-phase sources with the phase's messages), HEAD.
// Usage: node bundle-compare.mjs <dirA> <dirB> <dirHEAD>   (each dir holds the adapter output under build/)
// Classification as in measure.mjs: a voter node is node 0, node 1 or a node whose source names a (voters) route;
// an admin node names pages/admin/; the voter closure is the start entry's imports plus every voter node's imports;
// admin-only files are admin nodes' imports outside the voter closure; app.css is node 0's stylesheets.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// max-h-[50vh]: CheckboxGroup; rounded-box border-s-4: ErrorSummary; items-start border-s-4: StatusBanner.
const MARKERS = ['max-h-[50vh]', 'rounded-box border-s-4', 'items-start border-s-4'];
const CSS_PROBES = ['max-height:50vh', 'border-inline-start-width:4px'];

function snapshot(dir) {
  const root = path.join(dir, 'build');
  const client = path.join(root, 'client');
  const serverNodes = path.join(root, 'server/nodes');
  const list = (src, name) => JSON.parse(src.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))?.[1] ?? '[]');
  const read = (f) => fs.readFileSync(path.join(client, f));
  const nodes = fs
    .readdirSync(serverNodes)
    .filter((f) => f.endsWith('.js'))
    .map((f) => {
      const src = fs.readFileSync(path.join(serverNodes, f), 'utf8');
      return { index: Number(f.replace('.js', '')), src, imports: list(src, 'imports'), stylesheets: list(src, 'stylesheets') };
    });
  const voter = nodes.filter((n) => n.index <= 1 || n.src.includes('(voters)'));
  const admin = nodes.filter((n) => n.src.includes('pages/admin/'));
  const startImports = JSON.parse(
    fs.readFileSync(path.join(root, 'server/manifest.js'), 'utf8').match(/client: \{[^}]*imports:(\[[^\]]*\])/)[1]
  );
  const voterJs = [...new Set([...startImports, ...voter.flatMap((n) => n.imports)])].sort();
  const adminOnlyJs = [...new Set(admin.flatMap((n) => n.imports).filter((f) => !voterJs.includes(f)))].sort();
  const appCss = nodes.find((n) => n.index === 0).stylesheets;
  const allCss = fs
    .readdirSync(path.join(client, '_app/immutable/assets'))
    .filter((f) => f.endsWith('.css'))
    .map((f) => `_app/immutable/assets/${f}`);
  const allJs = fs
    .readdirSync(path.join(client, '_app/immutable'), { recursive: true })
    .filter((f) => f.endsWith('.js'))
    .map((f) => `_app/immutable/${f}`);
  const total = (files) =>
    files.reduce(
      (acc, f) => {
        const b = read(f);
        acc.raw += b.length;
        acc.gzip += zlib.gzipSync(b, { level: 9 }).length;
        return acc;
      },
      { files: files.length, raw: 0, gzip: 0 }
    );
  const filesWith = (files, needle) => files.filter((f) => read(f).toString('utf8').includes(needle)).length;
  const occurrences = (files, needle) =>
    files.reduce((n, f) => n + read(f).toString('utf8').split(needle).length - 1, 0);
  const appCssText = appCss.map((f) => read(f).toString('utf8')).join('\n');
  const allCssText = allCss.map((f) => read(f).toString('utf8')).join('\n');
  return {
    dir,
    voterJs,
    adminOnlyJs,
    sizes: { voterJs: total(voterJs), adminOnlyJs: total(adminOnlyJs), appCss: total(appCss) },
    bitsUi: {
      voterJs: filesWith(voterJs, 'bits-ui'),
      allClientJs: filesWith(allJs, 'bits-ui'),
      allClientCss: filesWith(allCss, 'bits-ui')
    },
    markers: Object.fromEntries(
      MARKERS.map((m) => [m, { voterJs: occurrences(voterJs, m), adminOnlyJs: occurrences(adminOnlyJs, m) }])
    ),
    cssProbes: Object.fromEntries(
      CSS_PROBES.map((p) => [p, { appCss: appCssText.includes(p), allClientCss: allCssText.includes(p) }])
    ),
    classes: classSelectors(appCssText),
    size: (f) => read(f).length,
    text: (f) => read(f).toString('utf8')
  };
}

/** The class names that appear in the selectors of a stylesheet, unescaped. */
function classSelectors(css) {
  const withoutBodies = css.replace(/\{[^{}]*\}/g, '{}');
  const names = new Set();
  for (const m of withoutBodies.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g)) {
    const name = m[1].replace(/\\(.)/g, '$1');
    if (/^[0-9]/.test(name)) continue;
    names.add(name);
  }
  return names;
}

const [dirA, dirB, dirH] = process.argv.slice(2);
if (!dirA || !dirB || !dirH) {
  console.error('usage: node bundle-compare.mjs <dirA> <dirB> <dirHEAD>');
  process.exit(2);
}
const snaps = { A: snapshot(dirA), B: snapshot(dirB), HEAD: snapshot(dirH) };
const delta = (x, y) => ({ raw: y.raw - x.raw, gzip: y.gzip - x.gzip, files: y.files - x.files });
/**
 * Pair the voter-closure files of two builds (nodes by index, the entry by name, chunks by nearest size) and list the
 * pairs whose byte size differs, with each changed file's kit-marker count.
 */
function pairedChanges(from, to) {
  const key = (f) => f.match(/nodes\/(\d+)\./)?.[1]?.replace(/^/, 'node') ?? f.match(/entry\/(\w+)\./)?.[1]?.replace(/^/, 'entry') ?? null;
  const used = new Set();
  const pairs = [];
  for (const f of to.voterJs.filter((x) => key(x))) {
    const g = from.voterJs.find((x) => key(x) === key(f));
    used.add(g);
    pairs.push([g, f]);
  }
  for (const f of to.voterJs.filter((x) => !key(x)).sort((x, y) => to.size(y) - to.size(x))) {
    let best;
    for (const g of from.voterJs) {
      if (used.has(g) || key(g)) continue;
      if (!best || Math.abs(from.size(g) - to.size(f)) < Math.abs(from.size(best) - to.size(f))) best = g;
    }
    used.add(best);
    pairs.push([best, f]);
  }
  return pairs
    .filter(([g, f]) => g === undefined || from.size(g) !== to.size(f))
    .map(([g, f]) => ({
      from: g,
      to: f,
      delta: to.size(f) - (g ? from.size(g) : 0),
      kitMarkers: MARKERS.reduce((n, m) => n + to.text(f).split(m).length - 1, 0)
    }));
}

const out = {
  snapshots: Object.fromEntries(
    Object.entries(snaps).map(([k, s]) => [k, { sizes: s.sizes, bitsUi: s.bitsUi, markers: s.markers, cssProbes: s.cssProbes }])
  ),
  deltas: {
    voterJs: { 'B-A': delta(snaps.A.sizes.voterJs, snaps.B.sizes.voterJs), 'HEAD-B': delta(snaps.B.sizes.voterJs, snaps.HEAD.sizes.voterJs), 'HEAD-A': delta(snaps.A.sizes.voterJs, snaps.HEAD.sizes.voterJs) },
    adminOnlyJs: { 'HEAD-A': delta(snaps.A.sizes.adminOnlyJs, snaps.HEAD.sizes.adminOnlyJs) },
    appCss: { 'B-A': delta(snaps.A.sizes.appCss, snaps.B.sizes.appCss), 'HEAD-B': delta(snaps.B.sizes.appCss, snaps.HEAD.sizes.appCss), 'HEAD-A': delta(snaps.A.sizes.appCss, snaps.HEAD.sizes.appCss) }
  },
  voterJsChangedFiles: { 'B-vs-A': pairedChanges(snaps.A, snaps.B), 'HEAD-vs-B': pairedChanges(snaps.B, snaps.HEAD) },
  appCssClasses: {
    'added (HEAD not A)': [...snaps.HEAD.classes].filter((c) => !snaps.A.classes.has(c)).sort(),
    'removed (A not HEAD)': [...snaps.A.classes].filter((c) => !snaps.HEAD.classes.has(c)).sort()
  }
};
console.log(JSON.stringify(out, null, 1));
