// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { isInside, isServerOnlyOverlayPath, scanAdminExtension } from './adminExtension';
import { scanApiExtension } from './apiExtension';
import { ALLOWED_FRAMEWORK_IMPORTS, OVERLAY_DIR_VARIABLE, PUBLIC_MODULES } from '../../extensionContract.js';
import { ICONS } from '../../src/lib/components/icon/icons';
import { extensionMessageKeys, readInstanceMessages } from '../i18n/instanceMessages';

/**
 * The downstream fixture under `tests/downstream-fixture/instance/` is shaped as a downstream's overlay: these cases hold it to the contract the scanner, the message validator and the plugin enforce, and to the import rule only the contract page states.
 */

const frontendDir = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const repoRoot = path.resolve(frontendDir, '../..');
const overlayDir = path.join(repoRoot, 'tests/downstream-fixture/instance');
const adminDir = path.join(overlayDir, 'admin');
const env = { [OVERLAY_DIR_VARIABLE]: overlayDir };

/** Every compiled locale, sorted. */
const LOCALES = (
  JSON.parse(fs.readFileSync(path.join(frontendDir, 'project.inlang/settings.json'), 'utf8')) as {
    locales: Array<string>;
  }
).locales.toSorted();

/** Every file under `dir`, recursively, as absolute paths. */
function filesUnder(dir: string): Array<string> {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
}

/** The fixture's `.ts` and `.svelte` modules. */
function fixtureModules(): Array<string> {
  return filesUnder(overlayDir).filter((file) => /\.(ts|svelte)$/.test(file));
}

/** Every module specifier a `.ts` or `.svelte` file imports or re-exports, statically or dynamically. */
function importSpecifiers(file: string): Array<string> {
  const source = fs.readFileSync(file, 'utf8');
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  ];
  return patterns.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => match[1]));
}

/** Whether a specifier is one of the allowed framework imports, `x/*` matching every module below `x`. */
function isFrameworkImport(specifier: string): boolean {
  return ALLOWED_FRAMEWORK_IMPORTS.some((allowed) =>
    allowed.endsWith('/*') ? specifier.startsWith(allowed.slice(0, -1)) : specifier === allowed
  );
}

/** The file a relative specifier of `importer` names: the path itself when it is a file, else the path with `.ts`. */
function resolveRelative(importer: string, specifier: string): string {
  const target = path.resolve(path.dirname(importer), specifier);
  return fs.existsSync(target) && fs.statSync(target).isFile() ? target : `${target}.ts`;
}

/** The parsed message file of `locale`. */
function readMessages(locale: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(overlayDir, 'messages', `${locale}.json`), 'utf8'));
}

/**
 * Every server-only module the client half of an overlay reaches: the modules the page components and the project selection import, transitively through relative imports, that `isServerOnlyOverlayPath` marks, and `$extension-server` itself. Type-only imports are followed too, which is stricter than the bundle.
 * @returns Each reached server-only module as `<importer>: <specifier>`, relative to `admin/`.
 */
function serverModulesReachedFromClient(admin: string, entries: Array<string>): Array<string> {
  const reached: Array<string> = [];
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length > 0) {
    const file = queue.shift()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of importSpecifiers(file)) {
      const target = specifier.startsWith('.') ? resolveRelative(file, specifier) : null;
      if (specifier === PUBLIC_MODULES.server || (target && isServerOnlyOverlayPath(target, admin)))
        reached.push(`${path.relative(admin, file)}: ${specifier}`);
      else if (target && /\.(ts|svelte)$/.test(target)) queue.push(target);
    }
  }
  return reached;
}

describe('the downstream fixture', () => {
  test('the scanner accepts it: one page with a server module, one navigation entry, a project selection and shared modules', () => {
    const scan = scanAdminExtension({
      overlayDir,
      iconNames: Object.keys(ICONS),
      messageKeys: extensionMessageKeys({ frontendDir, repoRoot, env })
    });
    expect(scan.dir).toBe(adminDir);
    expect(scan.pages).toEqual([
      {
        name: 'overview',
        component: path.join(adminDir, 'pages/overview/Page.svelte'),
        server: path.join(adminDir, 'pages/overview/page.server.ts')
      }
    ]);
    expect(scan.nav).toEqual([{ page: 'overview', label: 'ext.fixture.nav', icon: 'list' }]);
    expect(scan.projectSelection).toBe(path.join(adminDir, 'ProjectSelection.svelte'));
    expect(fs.existsSync(path.join(adminDir, 'lib/ProjectsTable.svelte'))).toBe(true);
    expect(fs.existsSync(path.join(adminDir, 'lib/queue.server.ts'))).toBe(true);
  });

  test('the scanner accepts its endpoint', () => {
    expect(scanApiExtension({ overlayDir })).toEqual({
      dir: path.join(overlayDir, 'api'),
      endpoints: [{ name: 'preview', module: path.join(overlayDir, 'api/preview/server.ts') }]
    });
  });

  test('the message validator accepts one file per compiled locale, each opening ext.fixture with the same keys and overriding nothing', () => {
    const { overrides, extensions } = readInstanceMessages({ frontendDir, repoRoot, env });
    expect([...extensions.keys()]).toEqual(['ext.fixture']);
    const byLocale = extensions.get('ext.fixture')!;
    expect([...byLocale.keys()].sort()).toEqual(LOCALES);
    const defaultKeys = Object.keys(byLocale.get('en')!).sort();
    expect(defaultKeys).toContain('ext.fixture.nav');
    for (const locale of LOCALES) expect(Object.keys(byLocale.get(locale)!).sort(), locale).toEqual(defaultKeys);
    for (const locale of LOCALES) expect(overrides.get(locale), locale).toEqual({});
  });

  test('its message files use more than one spelling: en nested, fi dotted', () => {
    expect(Object.keys(readMessages('en'))).toEqual(['ext']);
    const fiKeys = Object.keys(readMessages('fi'));
    expect(fiKeys.length).toBeGreaterThan(1);
    for (const key of fiKeys) expect(key).toMatch(/^ext\.fixture\.[^.]+/);
  });

  test('every import is a public module, an allowed framework import or a relative path inside the fixture', () => {
    const modules = fixtureModules();
    expect(modules.length).toBeGreaterThanOrEqual(5);
    const refused: Array<string> = [];
    for (const file of modules) {
      for (const specifier of importSpecifiers(file)) {
        const allowed =
          specifier === PUBLIC_MODULES.client ||
          specifier === PUBLIC_MODULES.server ||
          isFrameworkImport(specifier) ||
          (specifier.startsWith('.') && isInside(resolveRelative(file, specifier), overlayDir));
        if (!allowed) refused.push(`${path.relative(overlayDir, file)}: ${specifier}`);
      }
    }
    expect(refused).toEqual([]);
  });

  test('it holds no staticSettings.json, and its asset lies under static/ext/', () => {
    expect(fs.existsSync(path.join(overlayDir, 'staticSettings.json'))).toBe(false);
    expect(fs.existsSync(path.join(overlayDir, 'static/ext/fixture-mark.svg'))).toBe(true);
  });

  test('its shared server helper is server-only, and no component imports a server-only module', () => {
    expect(isServerOnlyOverlayPath(path.join(adminDir, 'lib/queue.server.ts'), adminDir)).toBe(true);
    const leaks: Array<string> = [];
    for (const file of fixtureModules().filter((module) => module.endsWith('.svelte'))) {
      for (const specifier of importSpecifiers(file)) {
        const serverOnly =
          specifier === PUBLIC_MODULES.server ||
          (specifier.startsWith('.') && isServerOnlyOverlayPath(resolveRelative(file, specifier), adminDir));
        if (serverOnly) leaks.push(`${path.relative(overlayDir, file)}: ${specifier}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  test('the client half reaches no server-only module through any chain of imports', () => {
    const scan = scanAdminExtension({
      overlayDir,
      iconNames: Object.keys(ICONS),
      messageKeys: extensionMessageKeys({ frontendDir, repoRoot, env })
    });
    const entries = [...scan.pages.map(({ component }) => component), scan.projectSelection!];
    expect(serverModulesReachedFromClient(adminDir, entries)).toEqual([]);
  });

  test('control: a server-only module two imports away from a page component is found', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fixture-closure-'));
    try {
      const admin = path.join(root, 'admin');
      function write(rel: string, content: string): void {
        fs.mkdirSync(path.dirname(path.join(admin, rel)), { recursive: true });
        fs.writeFileSync(path.join(admin, rel), content);
      }
      write('pages/x/Page.svelte', '<script lang="ts">\n  import { rows } from \'../../lib/format\';\n</script>\n');
      write('lib/format.ts', "export { rows } from './secret.server';\n");
      write('lib/secret.server.ts', 'export const rows = [];\n');
      expect(serverModulesReachedFromClient(admin, [path.join(admin, 'pages/x/Page.svelte')])).toEqual([
        'lib/format.ts: ./secret.server'
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
