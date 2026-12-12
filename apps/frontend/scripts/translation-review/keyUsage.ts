/**
 * The key-usage map of the translation review: for every message key, the source files that name it, the screen each file is shown on, whether the Contestant App reaches the file through its import graph, and whether a use site renders the text in a box whose width limits a single word.
 *
 * Keys are found as string literals anywhere in a module (inside `t()` or not, as in a `message:` field), and template literals are resolved by their static parts: `` `common.${type}.singular` `` names every key `common.<one segment>.singular`, and `` `prefix.${x}` `` every key under `prefix.`. A key no module names is reported as {@link NOT_FOUND}.
 */

import fs from 'node:fs';
import path from 'node:path';

/** The `whereShown` of a key no module names. */
export const NOT_FOUND = 'not found by the map';

/** The kinds of box whose width limits a word of their label at a phone width. */
export const WIDTH_KINDS = ['button', 'tab', 'radio', 'h1'] as const;

/** A box whose width limits a word of its label: a `Button` `text`, a tab label, a radio option label or an `h1`. */
export type WidthKind = (typeof WIDTH_KINDS)[number];

/** How one key is used. */
export interface KeyUse {
  /** The screens joined with `; `, or {@link NOT_FOUND}. */
  whereShown: string;
  /** Every screen a module naming the key is shown on, the candidate's first. */
  screens: Array<string>;
  /** The screens of the modules of the Contestant App's import graph that name the key, the candidate's first. */
  contestantScreens: Array<string>;
  /** Whether a module of the Contestant App's import graph names the key. */
  contestantApp: boolean;
  /** The kind of width-limited box a use site renders the key in, if any. */
  widthKind?: WidthKind;
  /** The modules naming the key, relative to the source directory. */
  files: Array<string>;
}

/** The map {@link buildKeyUsage} returns. */
export interface KeyUsage {
  /**
   * How a key is used. A plural variant's suffix (`#0/count=1`) is ignored.
   * @param key - A full message key.
   */
  usageOf(key: string): KeyUse;
  /** The modules of the Contestant App's import graph, relative to the source directory. */
  contestantFiles: ReadonlySet<string>;
}

/** Options for {@link buildKeyUsage}. */
export interface BuildKeyUsageOptions {
  /** `apps/frontend/src`. */
  srcDir: string;
  /** `apps/frontend/messages`; the namespaces are the top-level names of its `en/*.json` files. */
  messagesDir: string;
}

/** One place a module names a key. */
interface UseSite {
  file: string;
  /** The literal key, or the pattern of a template literal. */
  match: { literal: string } | { pattern: RegExp };
  widthKind?: WidthKind;
}

/**
 * Build the key-usage map of a source tree.
 * @param options - See {@link BuildKeyUsageOptions}.
 * @returns The map.
 */
export function buildKeyUsage({ srcDir, messagesDir }: BuildKeyUsageOptions): KeyUsage {
  const namespaces = readNamespaces(path.join(messagesDir, 'en'));
  const files = sourceFiles(srcDir).map((file) => toPosix(path.relative(srcDir, file)));
  const imports = new Map<string, Array<string>>();
  const sites: Array<UseSite> = [];
  for (const file of files) {
    const content = blankComments(fs.readFileSync(path.join(srcDir, file), 'utf8'));
    imports.set(file, findImports(content, file, srcDir));
    sites.push(...findKeySites(content, file, namespaces));
  }
  const importers = buildImporters(imports);
  const contestantFiles = closure(
    files.filter((file) => ROOT_FILES.includes(file) || ROOT_DIRS.some((dir) => file.startsWith(dir))),
    imports
  );
  function screenOf(file: string): string {
    return screen(file, importers);
  }

  return {
    contestantFiles,
    usageOf(key: string): KeyUse {
      const base = key.split('#')[0];
      const matching = sites.filter(({ match }) =>
        'literal' in match ? base === match.literal || base.startsWith(`${match.literal}.`) : match.pattern.test(base)
      );
      const usedFiles = [...new Set(matching.map((site) => site.file))].sort();
      const screens = [...new Set(usedFiles.map(screenOf))].sort(byScreen);
      const contestantScreens = [...new Set(usedFiles.filter((file) => contestantFiles.has(file)).map(screenOf))].sort(
        byScreen
      );
      return {
        whereShown: screens.length ? screens.join('; ') : NOT_FOUND,
        screens,
        contestantScreens,
        contestantApp: contestantScreens.length > 0,
        widthKind: matching.find((site) => site.widthKind)?.widthKind,
        files: usedFiles
      };
    }
  };
}

/** The route files that wrap every page; each starts the Contestant App's graph. */
const ROOT_FILES = ['routes/+layout.svelte', 'routes/+layout.ts', 'routes/+layout.server.ts', 'routes/+error.svelte'];

/** The directories every file of which starts the Contestant App's graph: the two contestant directories, and the confirm page every mailed link opens. */
const ROOT_DIRS = ['routes/contestant/', 'lib/contestant/', 'routes/auth/confirm/'];

/**
 * The namespaces of the catalogue: the top-level names of every file of one locale.
 */
function readNamespaces(localeDir: string): Array<string> {
  return fs
    .readdirSync(localeDir)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => Object.keys(JSON.parse(fs.readFileSync(path.join(localeDir, name), 'utf8'))))
    .sort((a, b) => b.length - a.length);
}

/**
 * Every `.svelte`, `.ts` and `.js` source file under `dir`, without generated output and test files.
 */
function sourceFiles(dir: string): Array<string> {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.includes(entry.name) ? [] : sourceFiles(full);
    return /\.(svelte|ts|js)$/.test(entry.name) && !/\.(test|spec|testUtils)\.|\.d\.ts$/.test(entry.name) ? [full] : [];
  });
}

/** Directories holding generated output or test helpers: the Paraglide output and the generated `TranslationKey` union, which names every key. */
const SKIPPED_DIRS = ['paraglide', 'generated', '__tests__', 'node_modules'];

function toPosix(file: string): string {
  return file.split(path.sep).join('/');
}

/**
 * The modules a file imports or re-exports at run time, relative to the source directory. Type-only imports are left out, and so is any specifier that does not resolve to a file of the tree.
 */
function findImports(content: string, file: string, srcDir: string): Array<string> {
  const specifiers = [
    ...[
      ...content.matchAll(/(?:^|[\s;{}>])(?:import|export)\s+(type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"\n]+)['"]/g)
    ]
      .filter((match) => !match[1])
      .map((match) => match[2]),
    ...[...content.matchAll(/\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g)].map((match) => match[1])
  ];
  const resolved = specifiers
    .map((specifier) => resolveSpecifier(specifier, file, srcDir))
    .filter((target): target is string => target !== undefined);
  return [...new Set(resolved)];
}

/**
 * Resolve an import specifier to a file of the tree, trying the extensions and the `index` module a bare directory or extensionless path names.
 */
function resolveSpecifier(specifier: string, file: string, srcDir: string): string | undefined {
  let target: string | undefined;
  const alias = ALIASES.find(([prefix]) => specifier.startsWith(prefix));
  if (alias) target = alias[1] + specifier.slice(alias[0].length);
  else if (specifier.startsWith('./') || specifier.startsWith('../'))
    target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
  if (!target || target.startsWith('..')) return undefined;
  for (const candidate of [
    target,
    `${target}.ts`,
    `${target}.svelte`,
    `${target}.js`,
    `${target}/index.ts`,
    `${target}/index.js`
  ]) {
    const full = path.join(srcDir, candidate);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return candidate;
  }
  return undefined;
}

/** The subpath imports of `apps/frontend/package.json` and SvelteKit's `$lib`, by the directory under `src` they name. */
const ALIASES: ReadonlyArray<[string, string]> = [
  ['#lib/', 'lib/'],
  ['$lib/', 'lib/'],
  ['#types/', 'lib/types/'],
  ['#contestant/', 'lib/contestant/'],
  ['#layouts/', 'lib/layouts/']
];

/**
 * Every key a file names: string literals that start with a namespace and a dot, and template literals that do, resolved by their static parts.
 */
function findKeySites(content: string, file: string, namespaces: ReadonlyArray<string>): Array<UseSite> {
  if (!namespaces.length) return [];
  const namespace = `(?:${namespaces.map(escapeRegExp).join('|')})`;
  const sites: Array<UseSite> = [];
  for (const match of content.matchAll(new RegExp(`(['"\`])(${namespace}\\.[A-Za-z0-9_.-]*[A-Za-z0-9_-])\\1`, 'g')))
    sites.push({ file, match: { literal: match[2] }, widthKind: widthKindAt(content, match.index) });
  for (const match of content.matchAll(new RegExp(`\`(${namespace}\\.[^\`]*?\\$\\{[^\`]*)\``, 'g'))) {
    const source = match[1]
      .split(/\$\{[^}]*\}/)
      .map(escapeRegExp)
      .join('[^.]+');
    sites.push({
      file,
      match: { pattern: new RegExp(`^${source}(?:\\.|$)`) },
      widthKind: widthKindAt(content, match.index)
    });
  }
  return sites;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The width-limited box a key literal at `index` is rendered in, read from the markup just before it.
 */
function widthKindAt(content: string, index: number): WidthKind | undefined {
  const before = content.slice(Math.max(0, index - 400), index);
  if (/<Button\b[^<]*\btext=\{\s*t\(\s*$/.test(before)) return 'button';
  if (/<Radio\b[^<]*\blabel=\{\s*t\(\s*$/.test(before)) return 'radio';
  if (/\blabel:\s*t\(\s*$/.test(before)) {
    if (content.includes('<Tabs')) return 'tab';
    if (content.includes('<RadioGroup')) return 'radio';
  }
  if (/<h1\b[^>]*>[^<]*\{\s*t\(\s*$/.test(before)) return 'h1';
  return undefined;
}

/**
 * The importers of each module. A module re-exported by a barrel `index` counts the barrel's importers as its own, and a barrel is no module's importer.
 */
function buildImporters(imports: ReadonlyMap<string, ReadonlyArray<string>>): Map<string, Set<string>> {
  const importers = new Map<string, Set<string>>();
  function add(target: string, importer: string, seen: Set<string>): void {
    if (seen.has(target)) return;
    seen.add(target);
    if (!importers.has(target)) importers.set(target, new Set());
    importers.get(target)!.add(importer);
    if (isBarrel(target)) for (const next of imports.get(target) ?? []) add(next, importer, seen);
  }
  for (const [importer, targets] of imports) {
    if (isBarrel(importer)) continue;
    for (const target of targets) add(target, importer, new Set());
  }
  return importers;
}

/**
 * Every module reached from the roots through the import graph, the roots included.
 */
function closure(roots: ReadonlyArray<string>, imports: ReadonlyMap<string, ReadonlyArray<string>>): Set<string> {
  const reached = new Set<string>(roots);
  const queue = [...roots];
  while (queue.length) {
    for (const target of imports.get(queue.pop()!) ?? []) {
      if (reached.has(target)) continue;
      reached.add(target);
      queue.push(target);
    }
  }
  return reached;
}

/**
 * The route path of a file under `routes/`: route groups dropped, parameters kept.
 */
function routePath(file: string): string {
  const segments = path.posix.dirname(file).split('/').slice(1);
  return segments.filter((segment) => !(segment.startsWith('(') && segment.endsWith(')'))).join('/');
}

/**
 * The screen a file is shown on.
 * @param file - The file, relative to the source directory.
 * @param importers - The importers of each module, to name the screens a component is used on.
 * @param level - 0 for the file itself; an importer is named without its own importers.
 */
function screen(file: string, importers: ReadonlyMap<string, ReadonlySet<string>>, level = 0): string {
  if (/^routes\/\+(layout(\.server)?\.ts|layout\.svelte)$/.test(file)) return 'every page (root layout)';
  if (file === 'routes/+error.svelte') return 'error view';
  if (file.startsWith('routes/auth/confirm/')) return 'confirm page';
  if (file.startsWith('routes/admin/')) return `Admin App: ${routePath(file)}`;
  if (file.startsWith('routes/')) return routePath(file) || 'every page (root layout)';
  const name = path.posix.basename(file).replace(/\.(svelte|ts|js)$/, '');
  if (file.startsWith('lib/contestant/gates/') && file.endsWith('Gate.svelte'))
    return `gate: ${kebab(name.replace(/^Contestant/, '').replace(/Gate$/, ''))}`;
  if (file.startsWith('lib/admin/'))
    return `Admin App: ${file.endsWith('.svelte') ? `component ${name}` : `module ${file}`}`;
  if (!file.endsWith('.svelte')) return `module ${file}`;
  if (level > 0) return `component ${name}`;
  const usedOn = [...new Set([...(importers.get(file) ?? [])].map((importer) => screen(importer, importers, 1)))].sort(
    byScreen
  );
  if (!usedOn.length) return `component ${name}`;
  const more = usedOn.length > MAX_USED_ON ? `, and ${usedOn.length - MAX_USED_ON} more` : '';
  return `component ${name} (used on: ${usedOn.slice(0, MAX_USED_ON).join(', ')}${more})`;
}

/** The most screens a component's `used on` list names. */
const MAX_USED_ON = 4;

/**
 * Order screens with the candidate's first: the Contestant App's routes, its gates and the confirm page, then the rest, each alphabetically.
 */
export function byScreen(a: string, b: string): number {
  return screenRank(a) - screenRank(b) || a.localeCompare(b);
}

/** 0 for a screen of the candidate's, 1 for any other. */
function screenRank(screen: string): number {
  return /^(contestant\b|gate: |confirm page|component \S+ \(used on: (contestant\b|gate: ))/.test(screen) ? 0 : 1;
}

function kebab(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/** Whether a module is a barrel, an `index` module that re-exports its directory. */
function isBarrel(file: string): boolean {
  return /(^|\/)index\.(ts|js)$/.test(file);
}

/**
 * Replace every comment with spaces of the same length, so a key a comment mentions is not a use and the offsets of the rest are kept.
 */
function blankComments(content: string): string {
  return content
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(^|[^:'"`\\])\/\/[^\n]*/gm, (match, lead: string) => lead + blank(match.slice(lead.length)));
}

/** The same number of spaces as `text` has characters, its line breaks kept. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, ' ');
}
