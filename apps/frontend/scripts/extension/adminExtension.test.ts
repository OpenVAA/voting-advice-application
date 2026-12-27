// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  isServerOnlyOverlayPath,
  renderNavModule,
  renderPagesModule,
  renderServerModule,
  scanAdminExtension
} from './adminExtension';
import type { AdminExtensionScan } from './adminExtension';

const ICON_NAMES = ['home', 'list', 'settings'];

/** The overlay's downstream message keys the navigation labels of these cases name. */
const MESSAGE_KEYS = new Set(['ext.a.b', 'ext.fixture.nav.overview', 'ext.fixture.nav.queue']);

let root: string;
let overlayDir: string;
let adminDir: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-extension-'));
  overlayDir = path.join(root, 'instance');
  adminDir = path.join(overlayDir, 'admin');
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

/** Writes `admin/<rel>` with `content`, a string written as is or a value written as JSON. */
function write(rel: string, content: unknown = ''): string {
  const file = path.join(adminDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
}

function scan(): AdminExtensionScan {
  return scanAdminExtension({ overlayDir, iconNames: ICON_NAMES, messageKeys: MESSAGE_KEYS });
}

/** Expects the scan to throw an error naming `rel` (relative to the overlay directory) and matching `rule`. */
function expectRefusal(rel: string, rule: RegExp): void {
  let message = '';
  try {
    scan();
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message, 'the scan did not throw').not.toBe('');
  expect(message).toContain(path.join(overlayDir, rel));
  expect(message).toMatch(rule);
}

describe('scanAdminExtension: what it accepts', () => {
  test('an overlay without admin/ is an empty scan', () => {
    expect(scan()).toEqual({ dir: null, pages: [], nav: [], projectSelection: null });
  });

  test('an overlay directory that does not exist is an empty scan', () => {
    expect(
      scanAdminExtension({ overlayDir: path.join(root, 'missing'), iconNames: ICON_NAMES, messageKeys: MESSAGE_KEYS })
    ).toEqual({
      dir: null,
      pages: [],
      nav: [],
      projectSelection: null
    });
  });

  test('an empty admin/ answers its directory and nothing else', () => {
    fs.mkdirSync(adminDir, { recursive: true });
    expect(scan()).toEqual({ dir: adminDir, pages: [], nav: [], projectSelection: null });
  });

  test('a page with and a page without page.server.ts, sorted by name', () => {
    const zeta = write('pages/zeta/Page.svelte');
    const alpha = write('pages/alpha/Page.svelte');
    const alphaServer = write('pages/alpha/page.server.ts');
    expect(scan().pages).toEqual([
      { name: 'alpha', component: alpha, server: alphaServer },
      { name: 'zeta', component: zeta, server: null }
    ]);
  });

  test('nav.json is parsed and ProjectSelection.svelte noted', () => {
    write('pages/overview/Page.svelte');
    write('pages/queue/Page.svelte');
    const selection = write('ProjectSelection.svelte');
    const nav = [
      { page: 'overview', label: 'ext.fixture.nav.overview', icon: 'home' },
      { page: 'queue', label: 'ext.fixture.nav.queue', icon: 'list', severalProjects: true }
    ];
    write('nav.json', nav);
    const result = scan();
    expect(result.nav).toEqual(nav);
    expect(result.projectSelection).toBe(selection);
  });

  test("a page directory's own modules at any depth", () => {
    write('pages/overview/Page.svelte');
    write('pages/overview/Table.svelte');
    write('pages/overview/rows.ts');
    write('pages/overview/columns.json', []);
    write('pages/overview/parts/Row.svelte');
    expect(scan().pages.map(({ name }) => name)).toEqual(['overview']);
  });

  test('shared modules under admin/lib/, server-only ones included', () => {
    write('pages/overview/Page.svelte');
    write('lib/Shared.svelte');
    write('lib/format.ts');
    write('lib/server/rows.ts');
    write('lib/queue.server.ts');
    write('lib/deep/er/Widget.svelte');
    expect(() => scan()).not.toThrow();
  });

  test('a page name of 40 characters with digits and hyphens', () => {
    write(`pages/a${'-1'.repeat(19)}b/Page.svelte`);
    expect(scan().pages).toHaveLength(1);
  });
});

describe('scanAdminExtension: what it refuses', () => {
  test('admin/ that is a file', () => {
    fs.mkdirSync(overlayDir, { recursive: true });
    fs.writeFileSync(adminDir, '');
    expectRefusal('admin', /must be a directory/);
  });

  test('an entry of admin/ other than nav.json, ProjectSelection.svelte, pages/ and lib/', () => {
    write('styles.css');
    expectRefusal('admin/styles.css', /admin\/ may hold only nav\.json, ProjectSelection\.svelte, pages\/ and lib\//);
  });

  test('pages that is a file', () => {
    write('pages');
    expectRefusal('admin/pages', /must be a directory/);
  });

  test('lib that is a file', () => {
    write('lib');
    expectRefusal('admin/lib', /must be a directory/);
  });

  test('nav.json that is a directory', () => {
    fs.mkdirSync(path.join(adminDir, 'nav.json'), { recursive: true });
    expectRefusal('admin/nav.json', /must be a regular file/);
  });

  test('an entry of pages/ that is not a directory', () => {
    write('pages/README.md');
    expectRefusal('admin/pages/README.md', /each entry of pages\/ must be a page directory/);
  });

  test('a page name outside the pattern', () => {
    write('pages/Overview/Page.svelte');
    expectRefusal('admin/pages/Overview', /\^\[a-z\]\[a-z0-9-\]\{0,39\}\$/);
  });

  test('a page name of 41 characters', () => {
    write(`pages/a${'b'.repeat(40)}/Page.svelte`);
    expectRefusal(`admin/pages/a${'b'.repeat(40)}`, /\^\[a-z\]\[a-z0-9-\]\{0,39\}\$/);
  });

  test('the reserved page name build', () => {
    write('pages/build/Page.svelte');
    expectRefusal('admin/pages/build', /reserved/);
  });

  test('the reserved page name node_modules', () => {
    write('pages/node_modules/Page.svelte');
    expectRefusal('admin/pages/node_modules', /reserved/);
  });

  test.each([
    ['lib/build/x.ts', 'lib/build'],
    ['lib/node_modules/x.ts', 'lib/node_modules'],
    ['lib/deep/build/er/x.ts', 'lib/deep/build'],
    ['pages/overview/build/x.ts', 'pages/overview/build']
  ])('a reserved directory name below the walked directory: %s', (file, directory) => {
    write('pages/overview/Page.svelte');
    write(file);
    expectRefusal(`admin/${directory}:`, /reserved.*Docker build context/);
  });

  test('a page directory without Page.svelte', () => {
    write('pages/overview/page.server.ts');
    expectRefusal('admin/pages/overview', /Page\.svelte/);
  });

  test('a file of another extension in a page directory', () => {
    write('pages/overview/Page.svelte');
    write('pages/overview/notes.md');
    expectRefusal('admin/pages/overview/notes.md', /\.svelte, \.ts or \.json/);
  });

  test('a file of another extension in admin/lib/', () => {
    write('pages/overview/Page.svelte');
    write('lib/theme/colours.css');
    expectRefusal('admin/lib/theme/colours.css', /\.svelte, \.ts or \.json/);
  });

  test('a symbolic link in admin/lib/', () => {
    write('pages/overview/Page.svelte');
    const target = path.join(root, 'outside.ts');
    fs.writeFileSync(target, '');
    write('lib/inside.ts');
    fs.symlinkSync(target, path.join(adminDir, 'lib', 'linked.ts'));
    expectRefusal('admin/lib/linked.ts', /symbolic link/);
  });

  test('a symbolic link as a page directory', () => {
    const target = path.join(root, 'elsewhere');
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'Page.svelte'), '');
    fs.mkdirSync(path.join(adminDir, 'pages'), { recursive: true });
    fs.symlinkSync(target, path.join(adminDir, 'pages', 'overview'));
    expectRefusal('admin/pages/overview', /symbolic link/);
  });

  test('a symbolic link as Page.svelte', () => {
    const target = path.join(root, 'Page.svelte');
    fs.writeFileSync(target, '');
    fs.mkdirSync(path.join(adminDir, 'pages', 'overview'), { recursive: true });
    fs.symlinkSync(target, path.join(adminDir, 'pages', 'overview', 'Page.svelte'));
    expectRefusal('admin/pages/overview/Page.svelte', /symbolic link/);
  });

  test('admin/ itself a symbolic link', () => {
    const target = path.join(root, 'real-admin');
    fs.mkdirSync(target);
    fs.mkdirSync(overlayDir, { recursive: true });
    fs.symlinkSync(target, adminDir);
    expectRefusal('admin', /symbolic link/);
  });

  test('nav.json that is not JSON', () => {
    write('nav.json', '[{');
    expectRefusal('admin/nav.json', /not valid JSON/);
  });

  test('nav.json that is not an array', () => {
    write('nav.json', { page: 'overview' });
    expectRefusal('admin/nav.json', /must be an array of \{ page, label, icon \}/);
  });

  test('a nav entry that is not an object of exactly page, label and icon', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 'ext.a.b', icon: 'home', extra: 1 }]);
    expectRefusal('admin/nav.json', /entry 1 must be an object of exactly page, label and icon/);
  });

  test('a nav entry whose severalProjects is not true', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 'ext.a.b', icon: 'home', severalProjects: false }]);
    expectRefusal('admin/nav.json', /optionally severalProjects, which is true/);
  });

  test('a nav entry field that is not a string', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 7, icon: 'home' }]);
    expectRefusal('admin/nav.json', /entry 1 must be an object of exactly page, label and icon, each a string/);
  });

  test('more than 12 nav entries', () => {
    write('pages/overview/Page.svelte');
    write(
      'nav.json',
      Array.from({ length: 13 }, () => ({ page: 'overview', label: 'ext.a.b', icon: 'home' }))
    );
    expectRefusal('admin/nav.json', /at most 12 entries/);
  });

  test('a nav entry naming a page that does not exist', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'missing', label: 'ext.a.b', icon: 'home' }]);
    expectRefusal('admin/nav.json', /entry 1 names the page 'missing', which is not a directory under pages\//);
  });

  test('two nav entries naming one page', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [
      { page: 'overview', label: 'ext.fixture.nav.overview', icon: 'home' },
      { page: 'overview', label: 'ext.fixture.nav.queue', icon: 'list' }
    ]);
    expectRefusal('admin/nav.json', /entry 2 names the page 'overview' again; each page may be listed once/);
  });

  test('a nav label not beginning ext.', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 'adminApp.nav.home', icon: 'home' }]);
    expectRefusal('admin/nav.json', /entry 1's label 'adminApp\.nav\.home' must begin 'ext\.'/);
  });

  test("a nav label that is not a key of the overlay's ext. messages", () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 'ext.fixture.nav.missing', icon: 'home' }]);
    expectRefusal('admin/nav.json', /entry 1's label 'ext\.fixture\.nav\.missing' is not a message of the overlay/);
  });

  test('a nav icon that is not an IconName', () => {
    write('pages/overview/Page.svelte');
    write('nav.json', [{ page: 'overview', label: 'ext.a.b', icon: 'rocket' }]);
    expectRefusal('admin/nav.json', /entry 1's icon 'rocket' is not an icon name/);
  });
});

describe('isServerOnlyOverlayPath', () => {
  test.each([
    ['pages/x/page.server.ts', true],
    ['lib/queue.server.ts', true],
    ['lib/server/rows.ts', true],
    ['pages/x/server/helper.ts', true],
    ['lib/format.ts', false],
    ['pages/x/Page.svelte', false],
    ['lib/serverless.ts', false],
    ['lib/observer.ts', false]
  ])('%s → %s', (rel, expected) => {
    expect(isServerOnlyOverlayPath(path.join(adminDir, rel), adminDir)).toBe(expected);
  });

  test('a path outside admin/ is not an overlay module', () => {
    expect(isServerOnlyOverlayPath(path.join(root, 'server', 'x.ts'), adminDir)).toBe(false);
  });
});

describe('the module renderers', () => {
  /** Writes a module to the temporary root and imports it. */
  async function evaluate(name: string, source: string): Promise<Record<string, unknown>> {
    const file = path.join(root, `${name}.mjs`);
    fs.writeFileSync(file, source);
    return import(/* @vite-ignore */ pathToFileURL(file).href);
  }

  /** Writes a stub module and answers its absolute path. */
  function stub(name: string, source: string): string {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, source);
    return file;
  }

  const EMPTY: AdminExtensionScan = { dir: null, pages: [], nav: [], projectSelection: null };

  function expectFrozenRegistry(pages: unknown, names: Array<string>): void {
    expect(Object.getPrototypeOf(pages)).toBeNull();
    expect(Object.isFrozen(pages)).toBe(true);
    expect(Object.keys(pages as object).sort()).toEqual(names);
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty'])
      expect(Object.hasOwn(pages as object, name)).toBe(false);
  }

  test('an empty scan renders empty modules', async () => {
    const nav = await evaluate('nav-empty', renderNavModule(EMPTY));
    expect(nav.nav).toEqual([]);
    expect(nav.ProjectSelection).toBeNull();
    const pages = await evaluate('pages-empty', renderPagesModule(EMPTY));
    expectFrozenRegistry(pages.pages, []);
    const server = await evaluate('server-empty', renderServerModule(EMPTY));
    expectFrozenRegistry(server.pages, []);
    expect(server.actionNames).toEqual([]);
    expect(server.hasProjectSelection).toBe(false);
  });

  test('the nav module imports the project selection by its absolute path and lists the entries', async () => {
    const selection = stub('weird "dir"/ProjectSelection.js', 'export default "SELECTION";');
    const scanResult: AdminExtensionScan = {
      dir: adminDir,
      pages: [],
      nav: [{ page: 'overview', label: 'ext.a.b', icon: 'home' }],
      projectSelection: selection
    };
    const source = renderNavModule(scanResult);
    expect(source).toContain(JSON.stringify(selection));
    const nav = await evaluate('nav', source);
    expect(nav.ProjectSelection).toBe('SELECTION');
    expect(nav.nav).toEqual([{ page: 'overview', label: 'ext.a.b', icon: 'home' }]);
    expect(Object.isFrozen(nav.nav)).toBe(true);
  });

  test('the nav module never imports a page component', () => {
    const component = stub('pages/overview/Page.js', 'export default "OVERVIEW";');
    const source = renderNavModule({
      dir: adminDir,
      pages: [{ name: 'overview', component, server: null }],
      nav: [],
      projectSelection: null
    });
    expect(source).not.toContain(component);
  });

  test('the pages module maps each page name to its component in a frozen null-prototype registry', async () => {
    const overview = stub('pages/overview/Page.js', 'export default "OVERVIEW";');
    const queue = stub('pages/queue/Page.js', 'export default "QUEUE";');
    const pages = await evaluate(
      'pages',
      renderPagesModule({
        dir: adminDir,
        pages: [
          { name: 'overview', component: overview, server: null },
          { name: 'queue', component: queue, server: null }
        ],
        nav: [],
        projectSelection: null
      })
    );
    expectFrozenRegistry(pages.pages, ['overview', 'queue']);
    expect((pages.pages as Record<string, unknown>).overview).toBe('OVERVIEW');
  });

  test('the server module maps every page to its load and actions, and lists the action names', async () => {
    const overviewServer = stub(
      'pages/overview/page.server.js',
      'export const load = () => ({ a: 1 }); export const actions = { ping: () => "pong", refresh: () => 1 };'
    );
    const queueServer = stub('pages/queue/page.server.js', 'export const actions = { ping: () => "q" };');
    const server = await evaluate(
      'server',
      renderServerModule({
        dir: adminDir,
        pages: [
          { name: 'overview', component: 'unused', server: overviewServer },
          { name: 'plain', component: 'unused', server: null },
          { name: 'queue', component: 'unused', server: queueServer }
        ],
        nav: [],
        projectSelection: path.join(adminDir, 'ProjectSelection.svelte')
      })
    );
    const pages = server.pages as Record<string, { load?: () => unknown; actions?: Record<string, unknown> }>;
    expectFrozenRegistry(pages, ['overview', 'plain', 'queue']);
    expect(pages.overview.load?.()).toEqual({ a: 1 });
    expect(Object.keys(pages.overview.actions ?? {})).toEqual(['ping', 'refresh']);
    expect(pages.plain).toEqual({});
    expect(pages.queue.load).toBeUndefined();
    expect(server.actionNames).toEqual(['ping', 'refresh']);
    expect(server.hasProjectSelection).toBe(true);
  });

  test('the server module throws on evaluation, naming the page, when a page has a default action', async () => {
    const queueServer = stub('pages/queue/page.server.js', 'export const actions = { default: () => 1 };');
    const source = renderServerModule({
      dir: adminDir,
      pages: [{ name: 'queue', component: 'unused', server: queueServer }],
      nav: [],
      projectSelection: null
    });
    await expect(evaluate('server-default', source)).rejects.toThrow(/'queue'.*default action/);
  });
});
