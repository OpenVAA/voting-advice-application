import fs from 'node:fs';
import path from 'node:path';
import {
  ADMIN_EXTENSION_DIR,
  ADMIN_FILE_EXTENSIONS,
  ADMIN_NAV_FILE,
  ADMIN_PAGE_COMPONENT,
  ADMIN_PAGE_NAME_PATTERN,
  ADMIN_PAGE_SERVER,
  ADMIN_PAGES_DIR,
  ADMIN_PROJECT_SELECTION,
  ADMIN_RESERVED_PAGE_NAMES,
  ADMIN_SERVER_ONLY_PATTERNS,
  ADMIN_SHARED_DIR,
  MESSAGE_NAMESPACE_PREFIX,
  NAV_ENTRY_FIELDS,
  NAV_ENTRY_LIMIT
} from '../../extensionContract.js';
import { lstatOrNull, readJson, walk } from '../../overlayFiles.js';

/**
 * Scans and validates a downstream's Admin App extensions, the overlay directory's `admin/`, and renders the source of the virtual modules that register them. Only node built-ins and relative imports are used, because the frontend's Vite configuration loads this module through its config loader.
 *
 * The layout `admin/` may hold:
 * - `pages/<page>/Page.svelte`, required per page, with an optional `pages/<page>/page.server.ts` and any further `.svelte`, `.ts` or `.json` module of the page's own at any depth;
 * - `lib/**`, `.svelte`, `.ts` and `.json` modules the pages share, at any depth;
 * - `nav.json`, the navigation entries;
 * - `ProjectSelection.svelte`, the Admin App's project selection.
 *
 * Nothing else, and no symbolic link anywhere under `admin/`. Every refusal throws an error naming the path and the rule.
 */

/**
 * One navigation entry of `nav.json`, as validated.
 */
export interface AdminNavEntryScan {
  page: string;
  label: string;
  icon: string;
}

/**
 * One page directory under `pages/`.
 */
export interface AdminPageScan {
  /** The page's name, its directory's name and its URL segment. */
  name: string;
  /** The absolute path of its `Page.svelte`. */
  component: string;
  /** The absolute path of its `page.server.ts`, or `null` when it has none. */
  server: string | null;
}

/**
 * What {@link scanAdminExtension} found.
 */
export interface AdminExtensionScan {
  /** The absolute path of the overlay's `admin/`, or `null` when it has none. */
  dir: string | null;
  /** The pages, sorted by name. */
  pages: Array<AdminPageScan>;
  /** The navigation entries, in the order `nav.json` lists them. */
  nav: Array<AdminNavEntryScan>;
  /** The absolute path of `ProjectSelection.svelte`, or `null` when there is none. */
  projectSelection: string | null;
}

/**
 * The options of {@link scanAdminExtension}.
 */
export interface ScanAdminExtensionOptions {
  /** The absolute overlay directory, as `instanceDir` resolves it. */
  overlayDir: string;
  /** The names a navigation entry's `icon` may take. */
  iconNames: ReadonlyArray<string>;
  /** The keys of the overlay's downstream message namespaces, one of which each navigation entry's `label` must be. */
  messageKeys: ReadonlySet<string>;
}

/**
 * Scans and validates the overlay's `admin/`.
 * @param options - See {@link ScanAdminExtensionOptions}.
 * @returns The pages, navigation entries and project selection; an empty scan with `dir: null` when the overlay has no `admin/`.
 * @throws When anything under `admin/` breaks a rule of the layout; the error names the path and the rule.
 */
export function scanAdminExtension({
  overlayDir,
  iconNames,
  messageKeys
}: ScanAdminExtensionOptions): AdminExtensionScan {
  const dir = path.join(overlayDir, ADMIN_EXTENSION_DIR);
  const stats = lstatOrNull(dir);
  if (!stats) return { dir: null, pages: [], nav: [], projectSelection: null };
  if (stats.isSymbolicLink()) throw new Error(`${dir} is a symbolic link; it must be a directory.`);
  if (!stats.isDirectory()) throw new Error(`${dir} must be a directory.`);

  let pages: Array<AdminPageScan> = [];
  let navFile: string | null = null;
  let projectSelection: string | null = null;
  for (const name of fs.readdirSync(dir).sort()) {
    const entry = path.join(dir, name);
    const entryStats = fs.lstatSync(entry);
    refuseSymbolicLink(entry, entryStats);
    switch (name) {
      case ADMIN_PAGES_DIR:
        requireDirectory(entry, entryStats);
        pages = scanPages(entry);
        break;
      case ADMIN_SHARED_DIR:
        requireDirectory(entry, entryStats);
        walkModules(entry);
        break;
      case ADMIN_NAV_FILE:
        requireFile(entry, entryStats);
        navFile = entry;
        break;
      case ADMIN_PROJECT_SELECTION:
        requireFile(entry, entryStats);
        projectSelection = entry;
        break;
      default:
        throw new Error(
          `${entry} is not allowed: ${ADMIN_EXTENSION_DIR}/ may hold only ${ADMIN_NAV_FILE}, ${ADMIN_PROJECT_SELECTION}, ${ADMIN_PAGES_DIR}/ and ${ADMIN_SHARED_DIR}/.`
        );
    }
  }
  const nav = navFile
    ? readNav(navFile, {
        pageNames: new Set(pages.map(({ name }) => name)),
        iconNames: new Set(iconNames),
        messageKeys
      })
    : [];
  return { dir, pages, nav, projectSelection };
}

/**
 * Whether an overlay module must never reach the client: a `*.server.*` file, or a file under a `server/` directory, inside `admin/`.
 * @param absolutePath - The module's absolute path.
 * @param adminDir - The absolute path of the overlay's `admin/`.
 * @returns `true` for a server-only module inside `admin/`; `false` for any other module and for a path outside `admin/`.
 */
export function isServerOnlyOverlayPath(absolutePath: string, adminDir: string): boolean {
  if (!isInside(absolutePath, adminDir)) return false;
  const rel = `/${path.relative(adminDir, absolutePath).split(path.sep).join('/')}`;
  return SERVER_ONLY.some((pattern) => pattern.test(rel));
}

/**
 * Whether a path lies inside a directory.
 * @param file - The absolute path.
 * @param dir - The absolute path of the directory.
 * @returns `true` for a path below `dir`; `false` for `dir` itself and for any other path.
 */
export function isInside(file: string, dir: string): boolean {
  const relative = path.relative(dir, file);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/**
 * Renders the navigation module: `nav`, the validated entries, and `ProjectSelection`, the component or `null`. It imports no page component, so the Admin navigation does not pull the pages into every Admin page's bundle.
 * @param scan - The scan.
 * @returns The module's source.
 */
export function renderNavModule(scan: AdminExtensionScan): string {
  const lines: Array<string> = [];
  if (scan.projectSelection) lines.push(`import ProjectSelection0 from ${JSON.stringify(scan.projectSelection)};`);
  const entries = scan.nav.map((entry) => `Object.freeze(${JSON.stringify(entry)})`);
  lines.push(`export const nav = Object.freeze([${entries.join(', ')}]);`);
  lines.push(`export const ProjectSelection = ${scan.projectSelection ? 'ProjectSelection0' : 'null'};`);
  return `${lines.join('\n')}\n`;
}

/**
 * Renders the pages module: `pages`, each page name mapped to its component, in a frozen registry with no prototype, so only a registered page name is an own key.
 * @param scan - The scan.
 * @returns The module's source.
 */
export function renderPagesModule(scan: AdminExtensionScan): string {
  const lines = scan.pages.map(({ component }, i) => `import Page${i} from ${JSON.stringify(component)};`);
  const members = scan.pages.map(({ name }, i) => `${JSON.stringify(name)}: Page${i}`);
  lines.push(`export const pages = ${registry(members)};`);
  return `${lines.join('\n')}\n`;
}

/**
 * Renders the server module: `pages`, every page name mapped to `{ load?, actions? }` from its `page.server.ts` (an empty object for a page without one), in a frozen registry with no prototype; `actionNames`, every page's action names, sorted; and `hasProjectSelection`.
 *
 * Evaluating the module throws, naming the page, when a page's `load` is not a function, its `actions` is not an object, or its `actions` has a `default` action: the dispatcher serves every page's actions as named actions of one route, and SvelteKit refuses a route that mixes a default action with named ones.
 * @param scan - The scan.
 * @returns The module's source.
 */
export function renderServerModule(scan: AdminExtensionScan): string {
  const lines: Array<string> = [];
  const members: Array<string> = [];
  scan.pages.forEach(({ name, server }, i) => {
    if (server) {
      lines.push(`import * as Server${i} from ${JSON.stringify(server)};`);
      members.push(
        `${JSON.stringify(name)}: Object.freeze(checkServerModule(${JSON.stringify(name)}, { load: Server${i}.load, actions: Server${i}.actions }))`
      );
    } else {
      members.push(`${JSON.stringify(name)}: Object.freeze({})`);
    }
  });
  lines.push(
    'function checkServerModule(name, module) {',
    "  if (module.load !== undefined && typeof module.load !== 'function')",
    `    throw new Error(\`The Admin page '\${name}': ${ADMIN_PAGE_SERVER} exports a load that is not a function.\`);`,
    "  if (module.actions !== undefined && (typeof module.actions !== 'object' || module.actions === null))",
    `    throw new Error(\`The Admin page '\${name}': ${ADMIN_PAGE_SERVER} exports actions that are not an object.\`);`,
    "  if (module.actions && Object.hasOwn(module.actions, 'default'))",
    `    throw new Error(\`The Admin page '\${name}': ${ADMIN_PAGE_SERVER} exports a default action; only named actions are allowed.\`);`,
    '  const checked = {};',
    '  if (module.load !== undefined) checked.load = module.load;',
    '  if (module.actions !== undefined) checked.actions = module.actions;',
    '  return checked;',
    '}',
    `export const pages = ${registry(members)};`,
    'export const actionNames = Object.freeze([...new Set(Object.values(pages).flatMap((page) => (page.actions ? Object.keys(page.actions) : [])))].sort());',
    `export const hasProjectSelection = ${scan.projectSelection !== null};`
  );
  return `${lines.join('\n')}\n`;
}

/** {@link ADMIN_SERVER_ONLY_PATTERNS} compiled. */
const SERVER_ONLY = ADMIN_SERVER_ONLY_PATTERNS.map((source) => new RegExp(source));

/** {@link ADMIN_PAGE_NAME_PATTERN} compiled. */
const PAGE_NAME = new RegExp(ADMIN_PAGE_NAME_PATTERN);

/** A frozen object with no prototype holding `members`, as source. */
export function registry(members: Array<string>): string {
  return `Object.freeze(Object.assign(Object.create(null), { ${members.join(', ')} }))`;
}

/**
 * Scans `pages/`: every entry a page directory with a valid name holding `Page.svelte`, and only permitted modules at any depth.
 */
function scanPages(pagesDir: string): Array<AdminPageScan> {
  const pages: Array<AdminPageScan> = [];
  for (const name of fs.readdirSync(pagesDir).sort()) {
    const pageDir = path.join(pagesDir, name);
    const stats = fs.lstatSync(pageDir);
    refuseSymbolicLink(pageDir, stats);
    if (!stats.isDirectory())
      throw new Error(
        `${pageDir} is not allowed: each entry of ${ADMIN_PAGES_DIR}/ must be a page directory holding ${ADMIN_PAGE_COMPONENT}.`
      );
    requireSegmentName(pageDir, 'page');
    walkModules(pageDir);
    const component = path.join(pageDir, ADMIN_PAGE_COMPONENT);
    if (!isRegularFile(component))
      throw new Error(`${pageDir} has no ${ADMIN_PAGE_COMPONENT} file; every page needs one.`);
    const server = path.join(pageDir, ADMIN_PAGE_SERVER);
    if (fs.existsSync(server) && !isRegularFile(server)) throw new Error(`${server} must be a regular file.`);
    pages.push({ name, component, server: fs.existsSync(server) ? server : null });
  }
  return pages;
}

/**
 * Walks `dir`, refusing symbolic links, special files, directories below it with a reserved name and files whose extension is not a permitted one.
 */
export function walkModules(dir: string, extensions: ReadonlyArray<string> = ADMIN_FILE_EXTENSIONS): void {
  for (const { rel, abs } of walk(dir, dir)) {
    const directories = rel.split('/').slice(0, -1);
    const reserved = directories.findIndex((name) => ADMIN_RESERVED_PAGE_NAMES.includes(name));
    if (reserved !== -1)
      throw new Error(
        `${path.join(dir, ...directories.slice(0, reserved + 1))}: the directory name '${directories[reserved]}' ${describeReserved()}`
      );
    if (!extensions.includes(path.extname(abs)))
      throw new Error(
        `${abs} is not allowed: ${path.basename(dir)}/ holds only ${describeExtensions(extensions)} files.`
      );
  }
}

/**
 * Reads and validates `nav.json` against the scanned pages, the icon names and the overlay's downstream message keys.
 */
function readNav(
  file: string,
  {
    pageNames,
    iconNames,
    messageKeys
  }: { pageNames: ReadonlySet<string>; iconNames: ReadonlySet<string>; messageKeys: ReadonlySet<string> }
): Array<AdminNavEntryScan> {
  const parsed = readJson(file, file);
  const shape = `{ ${NAV_ENTRY_FIELDS.join(', ')} }`;
  if (!Array.isArray(parsed)) throw new Error(`${file} must be an array of ${shape} entries.`);
  if (parsed.length > NAV_ENTRY_LIMIT)
    throw new Error(`${file} lists ${parsed.length} entries; it may list at most ${NAV_ENTRY_LIMIT} entries.`);
  const listed = new Set<string>();
  return parsed.map((entry: unknown, i) => {
    const at = `${file}: entry ${i + 1}`;
    if (!isNavEntry(entry)) throw new Error(`${at} must be an object of exactly ${describeFields()}, each a string.`);
    if (!pageNames.has(entry.page))
      throw new Error(`${at} names the page '${entry.page}', which is not a directory under ${ADMIN_PAGES_DIR}/.`);
    if (listed.has(entry.page))
      throw new Error(`${at} names the page '${entry.page}' again; each page may be listed once.`);
    listed.add(entry.page);
    if (!entry.label.startsWith(MESSAGE_NAMESPACE_PREFIX))
      throw new Error(`${at}'s label '${entry.label}' must begin '${MESSAGE_NAMESPACE_PREFIX}'.`);
    if (!messageKeys.has(entry.label))
      throw new Error(
        `${at}'s label '${entry.label}' is not a message of the overlay's ${MESSAGE_NAMESPACE_PREFIX} namespaces; add it to the default locale's messages file.`
      );
    if (!iconNames.has(entry.icon)) throw new Error(`${at}'s icon '${entry.icon}' is not an icon name.`);
    return { page: entry.page, label: entry.label, icon: entry.icon };
  });
}

function isNavEntry(value: unknown): value is AdminNavEntryScan {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return (
    keys.length === NAV_ENTRY_FIELDS.length &&
    NAV_ENTRY_FIELDS.every(
      (field) => Object.hasOwn(value, field) && typeof (value as Record<string, unknown>)[field] === 'string'
    )
  );
}

/** `page, label and icon`. */
function describeFields(): string {
  return `${NAV_ENTRY_FIELDS.slice(0, -1).join(', ')} and ${NAV_ENTRY_FIELDS.at(-1)}`;
}

/** `.svelte, .ts or .json`. */
function describeExtensions(extensions: ReadonlyArray<string>): string {
  return `${extensions.slice(0, -1).join(', ')} or ${extensions.at(-1)}`;
}

/** Why a reserved directory name is refused. */
function describeReserved(): string {
  return `is reserved (${ADMIN_RESERVED_PAGE_NAMES.join(', ')}), because the Docker build context drops such directories.`;
}

/**
 * Refuses a page's or an endpoint's directory whose name is reserved or cannot be its URL segment.
 * @param dir - The absolute path of the directory.
 * @param what - What the directory holds, for the message.
 */
export function requireSegmentName(dir: string, what: 'page' | 'endpoint'): void {
  const name = path.basename(dir);
  if (ADMIN_RESERVED_PAGE_NAMES.includes(name))
    throw new Error(`${dir}: the ${what} name '${name}' ${describeReserved()}`);
  if (!PAGE_NAME.test(name))
    throw new Error(`${dir}: the ${what} name '${name}' must match ${ADMIN_PAGE_NAME_PATTERN}.`);
}

/**
 * Refuses a symbolic link.
 */
export function refuseSymbolicLink(file: string, stats: fs.Stats): void {
  if (stats.isSymbolicLink())
    throw new Error(`${file} is a symbolic link; symbolic links are not allowed in the overlay.`);
}

function requireDirectory(file: string, stats: fs.Stats): void {
  if (!stats.isDirectory()) throw new Error(`${file} must be a directory.`);
}

function requireFile(file: string, stats: fs.Stats): void {
  if (!stats.isFile()) throw new Error(`${file} must be a regular file.`);
}

/** Whether a path is a regular file. */
export function isRegularFile(file: string): boolean {
  return lstatOrNull(file)?.isFile() ?? false;
}
