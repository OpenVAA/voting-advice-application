// @vitest-environment node

// The node environment is required: this file imports `vite`, which loads esbuild, and esbuild asserts `new TextEncoder().encode('') instanceof Uint8Array`, which fails under jsdom.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build, loadConfigFromFile } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { OVERLAY_DIR_VARIABLE, VIRTUAL_MODULES } from './extensionContract.js';
import { renderNavModule, renderPagesModule, renderServerModule } from './scripts/extension/adminExtension';
import { ADMIN_EXTENSION_PLUGIN_NAME, adminExtension } from './vite.adminExtension';
import type { Plugin, PluginOption, UserConfig } from 'vite';
import type { AdminExtensionScan } from './scripts/extension/adminExtension';

const frontendDir = fileURLToPath(new URL('./', import.meta.url));
const appCssPath = path.join(frontendDir, 'src', 'app.css');

let repoRoot: string;
let adminDir: string;

beforeEach(() => {
  repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-admin-extension-'));
  adminDir = path.join(repoRoot, 'instance', 'admin');
});

afterEach(() => {
  fs.rmSync(repoRoot, { recursive: true, force: true });
});

/** Writes `admin/<rel>` with `content`. */
function write(rel: string, content = ''): string {
  const file = path.join(adminDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

/** A small overlay: two pages, one with a server module, a navigation entry and a project selection. */
function writeOverlay(): void {
  write('pages/overview/Page.svelte', '<p>overview</p>');
  write('pages/overview/page.server.ts', 'export const load = () => ({});');
  write('pages/second/Page.svelte', '<p>second</p>');
  write('ProjectSelection.svelte', '<p>selection</p>');
  write('nav.json', JSON.stringify([{ page: 'overview', label: 'ext.fixture.overview', icon: 'list' }]));
  writeMessages('en.json', { ext: { fixture: { overview: 'Overview' } } });
}

/** Writes the overlay's `messages/<filename>` with `content` as JSON. */
function writeMessages(filename: string, content: unknown): void {
  const file = path.join(repoRoot, 'instance', 'messages', filename);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(content));
}

function plugin(): Plugin {
  return adminExtension({ repoRoot, frontendDir, appCssPath, env: {} });
}

/** The handler of a plugin hook, whichever form the plugin gives it. */
function handler(hook: unknown): (...args: Array<unknown>) => unknown {
  if (typeof hook === 'function') return hook as (...args: Array<unknown>) => unknown;
  if (hook && typeof hook === 'object' && 'handler' in hook)
    return hook.handler as (...args: Array<unknown>) => unknown;
  throw new Error('the plugin has no such hook');
}

/** A plugin context of the given consumer, whose `error` throws its message and whose `resolve` resolves relative and absolute ids as paths. */
function context(consumer: 'client' | 'server' = 'server', importers: Array<string> = []) {
  return {
    environment: { config: { consumer } },
    getModuleInfo: () => ({ importers }),
    error(message: string): never {
      throw new Error(message);
    },
    async resolve(id: string, importer?: string) {
      return { id: path.resolve(importer ? path.dirname(importer) : repoRoot, id) };
    }
  };
}

async function runConfig(p: Plugin): Promise<UserConfig | null | undefined> {
  return (await handler(p.config).call(context(), {}, { command: 'build', mode: 'production' })) as
    UserConfig | null | undefined;
}

async function resolveId(p: Plugin, id: string, importer?: string, consumer: 'client' | 'server' = 'server') {
  return handler(p.resolveId).call(context(consumer), id, importer, {});
}

async function load(p: Plugin, id: string, consumer: 'client' | 'server' = 'server') {
  return handler(p.load).call(context(consumer), id, {});
}

async function transform(p: Plugin, code: string, id: string) {
  return (await handler(p.transform).call(context(), code, id)) as { code: string } | null | undefined;
}

/** The scan `scanAdminExtension` gives for the overlay written by the test, as the renderers take it. */
function expectedScan(): AdminExtensionScan {
  return {
    dir: adminDir,
    pages: [
      {
        name: 'overview',
        component: path.join(adminDir, 'pages/overview/Page.svelte'),
        server: path.join(adminDir, 'pages/overview/page.server.ts')
      },
      { name: 'second', component: path.join(adminDir, 'pages/second/Page.svelte'), server: null }
    ],
    nav: [{ page: 'overview', label: 'ext.fixture.overview', icon: 'list' }],
    projectSelection: path.join(adminDir, 'ProjectSelection.svelte')
  };
}

const EMPTY_SCAN: AdminExtensionScan = { dir: null, pages: [], nav: [], projectSelection: null };

describe('adminExtension: the plugin', () => {
  test('runs before the normal plugins', () => {
    expect(plugin().enforce).toBe('pre');
  });

  test('refuses a malformed overlay when the configuration loads, naming the path', async () => {
    write('stray.txt', 'x');
    await expect(runConfig(plugin())).rejects.toThrow(path.join(adminDir, 'stray.txt'));
  });

  test("accepts a navigation label the overlay's messages write nested", async () => {
    writeOverlay();
    const p = plugin();
    await runConfig(p);
    expect(await load(p, `\0${VIRTUAL_MODULES.nav}`)).toContain('"label":"ext.fixture.overview"');
  });

  test("refuses a navigation label missing from the overlay's messages, naming nav.json and the label", async () => {
    writeOverlay();
    writeMessages('en.json', { ext: { fixture: { other: 'Other' } } });
    const error = await runConfig(plugin()).then(
      () => null,
      (reason: Error) => reason
    );
    expect(error?.message).toContain(path.join(adminDir, 'nav.json'));
    expect(error?.message).toContain("label 'ext.fixture.overview' is not a message of the overlay");
  });

  test("checks navigation labels against the default locale's messages", async () => {
    writeOverlay();
    writeMessages('en.json', {});
    writeMessages('fi.json', { ext: { fixture: { overview: 'Yleiskatsaus' } } });
    const p = adminExtension({ repoRoot, frontendDir, appCssPath, env: {}, defaultLocale: 'fi' });
    await runConfig(p);
    expect(await load(p, `\0${VIRTUAL_MODULES.nav}`)).toContain('"label":"ext.fixture.overview"');
  });

  test('reads the overlay directory the environment names', async () => {
    const other = path.join(repoRoot, 'elsewhere');
    fs.mkdirSync(path.join(other, 'admin', 'pages', 'only'), { recursive: true });
    fs.writeFileSync(path.join(other, 'admin', 'pages', 'only', 'Page.svelte'), '<p>only</p>');
    const p = adminExtension({ repoRoot, frontendDir, appCssPath, env: { [OVERLAY_DIR_VARIABLE]: 'elsewhere' } });
    await runConfig(p);
    expect(await load(p, `\0${VIRTUAL_MODULES.pages}`)).toContain(
      JSON.stringify(path.join(other, 'admin', 'pages', 'only', 'Page.svelte'))
    );
  });
});

describe('adminExtension: the virtual modules', () => {
  test.each(Object.values(VIRTUAL_MODULES))('%s resolves to its internal id', async (id) => {
    const p = plugin();
    await runConfig(p);
    expect(await resolveId(p, id)).toBe(`\0${id}`);
  });

  test('other ids are left to the other plugins', async () => {
    const p = plugin();
    await runConfig(p);
    expect(await resolveId(p, 'virtual:openvaa/admin-extension-other')).toBeFalsy();
    expect(await resolveId(p, './Page.svelte', path.join(frontendDir, 'src/routes/+page.svelte'))).toBeFalsy();
    expect(await load(p, path.join(frontendDir, 'src/routes/+page.svelte'))).toBeFalsy();
  });

  test('each answers its renderer’s text for the overlay', async () => {
    writeOverlay();
    const p = plugin();
    await runConfig(p);
    expect(await load(p, `\0${VIRTUAL_MODULES.nav}`)).toBe(renderNavModule(expectedScan()));
    expect(await load(p, `\0${VIRTUAL_MODULES.pages}`)).toBe(renderPagesModule(expectedScan()));
    expect(await load(p, `\0${VIRTUAL_MODULES.server}`)).toBe(renderServerModule(expectedScan()));
  });

  test('an overlay without admin/ answers three empty modules', async () => {
    const p = plugin();
    await runConfig(p);
    expect(await load(p, `\0${VIRTUAL_MODULES.nav}`)).toBe(renderNavModule(EMPTY_SCAN));
    expect(await load(p, `\0${VIRTUAL_MODULES.pages}`)).toBe(renderPagesModule(EMPTY_SCAN));
    expect(await load(p, `\0${VIRTUAL_MODULES.server}`)).toBe(renderServerModule(EMPTY_SCAN));
  });
});

describe('adminExtension: the dev server may serve the overlay’s admin/', () => {
  test('admin/ is added to server.fs.allow when it exists', async () => {
    writeOverlay();
    expect((await runConfig(plugin()))?.server?.fs?.allow).toEqual([adminDir]);
  });

  test('nothing is added without admin/', async () => {
    expect((await runConfig(plugin()))?.server?.fs?.allow).toBeUndefined();
  });
});

describe('adminExtension: the Tailwind source line', () => {
  const css = "@import 'tailwindcss';\n";

  /** The `@source` lines of `code` that name a path, not an inline safelist. */
  function sourceLines(code: string): Array<string> {
    return code.split('\n').filter((line) => /^@source\s+["']/.test(line.trim()));
  }

  test('one @source line naming the whole admin/ directory is added to app.css when admin/ exists', async () => {
    writeOverlay();
    const p = plugin();
    await runConfig(p);
    const result = await transform(p, css, appCssPath);
    expect(result?.code.startsWith(css)).toBe(true);
    expect(sourceLines(result?.code ?? '')).toEqual([`@source ${JSON.stringify(adminDir.split(path.sep).join('/'))};`]);
  });

  test('the same holds for an id carrying a query', async () => {
    writeOverlay();
    const p = plugin();
    await runConfig(p);
    expect(sourceLines((await transform(p, css, `${appCssPath}?direct`))?.code ?? '')).toHaveLength(1);
  });

  test('no line is added without admin/', async () => {
    const p = plugin();
    await runConfig(p);
    expect((await transform(p, css, appCssPath))?.code ?? css).toBe(css);
  });

  test('no other module is transformed', async () => {
    writeOverlay();
    const p = plugin();
    await runConfig(p);
    expect(await transform(p, css, path.join(frontendDir, 'src', 'other.css'))).toBeFalsy();
  });
});

describe('vite.config.ts registers the plugin before Tailwind', () => {
  let names: Array<string>;
  const savedEnv = { ...process.env };

  /** Flattens a plugin option list, awaiting promised entries, into the plugins' names. */
  async function pluginNames(options: Array<PluginOption>): Promise<Array<string>> {
    const out: Array<string> = [];
    for (const option of options) {
      const value = await option;
      if (Array.isArray(value)) out.push(...(await pluginNames(value)));
      else if (value && typeof value === 'object' && 'name' in value) out.push(value.name);
    }
    return out;
  }

  beforeAll(async () => {
    const loaded = await loadConfigFromFile(
      { command: 'build', mode: 'production' },
      path.join(frontendDir, 'vite.config.ts'),
      frontendDir,
      'silent'
    );
    if (!loaded) throw new Error('vite.config.ts did not load');
    names = await pluginNames(loaded.config.plugins ?? []);
  }, 60_000);

  afterAll(() => {
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  });

  test('registers the plugin before Tailwind', () => {
    const own = names.indexOf(ADMIN_EXTENSION_PLUGIN_NAME);
    const tailwind = names.findIndex((name) => name.startsWith('@tailwindcss/vite'));
    expect(own, names.join(', ')).toBeGreaterThan(-1);
    expect(tailwind).toBeGreaterThan(-1);
    expect(own).toBeLessThan(tailwind);
  });
});

describe('adminExtension: server-only modules stay out of the client', () => {
  function page(): string {
    return path.join(adminDir, 'pages/x/Page.svelte');
  }
  const serverOnly: Array<[string, string]> = [
    ['./page.server.ts', 'pages/x/page.server.ts'],
    ['../../lib/q.server.ts', 'lib/q.server.ts'],
    ['../../lib/server/r.ts', 'lib/server/r.ts']
  ];

  async function configured(): Promise<Plugin> {
    write('pages/x/Page.svelte', '<p>x</p>');
    write('pages/x/page.server.ts', 'export const load = () => ({});');
    write('pages/x/Part.svelte', '<p>part</p>');
    write('lib/q.server.ts', 'export const q = 1;');
    write('lib/server/r.ts', 'export const r = 1;');
    write('lib/Table.svelte', '<table></table>');
    const p = plugin();
    await runConfig(p);
    return p;
  }

  async function message(run: () => unknown): Promise<string> {
    try {
      await run();
    } catch (error) {
      return (error as Error).message;
    }
    return '';
  }

  test('the client resolving the server virtual module is refused, naming it and its importer', async () => {
    const p = await configured();
    const text = await message(() => resolveId(p, VIRTUAL_MODULES.server, page(), 'client'));
    expect(text).toContain(VIRTUAL_MODULES.server);
    expect(text).toContain(page());
  });

  test('the client loading the server virtual module is refused, naming it and its importer', async () => {
    const p = await configured();
    const text = await message(() =>
      handler(p.load).call(context('client', [page()]), `\0${VIRTUAL_MODULES.server}`, {})
    );
    expect(text).toContain(VIRTUAL_MODULES.server);
    expect(text).toContain(page());
  });

  test.each(serverOnly)('the client resolving %s from a page is refused, naming it and the page', async (id, rel) => {
    const p = await configured();
    const text = await message(() => resolveId(p, id, page(), 'client'));
    expect(text).toContain(path.join(adminDir, rel));
    expect(text).toContain(page());
  });

  test.each(serverOnly)('the client loading %s is refused, naming it and its importer', async (_id, rel) => {
    const p = await configured();
    const importer = path.join(frontendDir, 'src/routes/+page.svelte');
    const text = await message(() => handler(p.load).call(context('client', [importer]), path.join(adminDir, rel), {}));
    expect(text).toContain(path.join(adminDir, rel));
    expect(text).toContain(importer);
  });

  test('an upstream module importing an overlay server module by path is refused at resolution', async () => {
    const p = await configured();
    const importer = path.join(frontendDir, 'src/routes/+page.svelte');
    const target = path.join(adminDir, 'lib/q.server.ts');
    const text = await message(() => resolveId(p, target, importer, 'client'));
    expect(text).toContain(target);
    expect(text).toContain(importer);
  });

  test.each(serverOnly)('the server resolves and loads %s freely', async (id, rel) => {
    const p = await configured();
    expect(await message(() => resolveId(p, id, page(), 'server'))).toBe('');
    expect(await message(() => load(p, path.join(adminDir, rel), 'server'))).toBe('');
  });

  test('the server resolves and loads the server virtual module', async () => {
    const p = await configured();
    expect(await resolveId(p, VIRTUAL_MODULES.server, page(), 'server')).toBe(`\0${VIRTUAL_MODULES.server}`);
    expect(await load(p, `\0${VIRTUAL_MODULES.server}`, 'server')).toContain('export const pages');
  });

  test('every module of api/ and the endpoints module are refused in the client', async () => {
    write('pages/x/Page.svelte', '<p>x</p>');
    const endpoint = path.join(path.dirname(adminDir), 'api/mcp/server.ts');
    const helper = path.join(path.dirname(adminDir), 'api/lib/plain.ts');
    for (const file of [endpoint, helper]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, 'export const GET = () => new Response();');
    }
    const p = plugin();
    await runConfig(p);
    expect(await message(() => resolveId(p, '../../../api/lib/plain.ts', page(), 'client'))).toContain(helper);
    expect(await message(() => load(p, helper, 'client'))).toContain(helper);
    expect(await message(() => resolveId(p, VIRTUAL_MODULES.endpoints, page(), 'client'))).toContain(page());
    expect(await message(() => load(p, helper, 'server'))).toBe('');
    expect(await load(p, `\0${VIRTUAL_MODULES.endpoints}`, 'server')).toContain(JSON.stringify(endpoint));
  });

  test('the client resolves and loads overlay modules that are not server-only', async () => {
    const p = await configured();
    for (const [id, rel] of [
      ['./Part.svelte', 'pages/x/Part.svelte'],
      ['../../lib/Table.svelte', 'lib/Table.svelte']
    ]) {
      expect(await message(() => resolveId(p, id, page(), 'client'))).toBe('');
      expect(await message(() => load(p, path.join(adminDir, rel), 'client'))).toBe('');
    }
    expect(await resolveId(p, VIRTUAL_MODULES.pages, page(), 'client')).toBe(`\0${VIRTUAL_MODULES.pages}`);
  });
});

describe('adminExtension: a client build of an overlay', () => {
  // Inside the repository, so the compiled components resolve `svelte` from its node_modules.
  const cacheDir = path.join(frontendDir, 'node_modules', '.cache');
  let scratch: string;

  beforeAll(() => {
    fs.mkdirSync(cacheDir, { recursive: true });
  });

  beforeEach(() => {
    scratch = fs.mkdtempSync(path.join(cacheDir, 'admin-extension-build-'));
    const admin = path.join(scratch, 'instance', 'admin');
    const files: Record<string, string> = {
      'pages/probe/page.server.ts': "export const marker = 'page-server-marker';",
      'lib/q.server.ts': "export const marker = 'lib-server-marker';",
      'lib/server/r.ts': "export const marker = 'lib-server-dir-marker';"
    };
    for (const [rel, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(admin, rel)), { recursive: true });
      fs.writeFileSync(path.join(admin, rel), content);
    }
    fs.writeFileSync(
      path.join(scratch, 'main.js'),
      `import { pages } from '${VIRTUAL_MODULES.pages}';\nconsole.log(Object.keys(pages));\n`
    );
  });

  afterEach(() => {
    fs.rmSync(scratch, { recursive: true, force: true });
  });

  /** Writes the probe page, importing `marker` from `from` when given. */
  function writePage(from?: string): void {
    const script = from
      ? `<script>import { marker } from '${from}';</script>\n<p>{marker}</p>\n`
      : '<p>probe-page</p>\n';
    fs.writeFileSync(path.join(scratch, 'instance', 'admin', 'pages', 'probe', 'Page.svelte'), script);
  }

  async function buildClient(): Promise<string> {
    const result = await build({
      configFile: false,
      root: scratch,
      logLevel: 'silent',
      plugins: [
        adminExtension({ repoRoot: scratch, frontendDir, appCssPath: path.join(scratch, 'app.css'), env: {} }),
        svelte({ configFile: false })
      ],
      build: { write: false, minify: false, rollupOptions: { input: path.join(scratch, 'main.js') } }
    });
    const outputs = Array.isArray(result) ? result : [result];
    return outputs
      .flatMap((output) => ('output' in output ? output.output : []))
      .map((chunk) => ('code' in chunk ? chunk.code : ''))
      .join('\n');
  }

  test.each([
    ['./page.server.ts', 'pages/probe/page.server.ts'],
    ['../../lib/q.server.ts', 'lib/q.server.ts'],
    ['../../lib/server/r.ts', 'lib/server/r.ts']
  ])(
    'a page importing %s fails the build with the plugin’s refusal',
    async (from, rel) => {
      writePage(from);
      await expect(buildClient()).rejects.toThrow(path.join(scratch, 'instance', 'admin', rel));
      await expect(buildClient()).rejects.toThrow(/server-only/);
    },
    60_000
  );

  test('the same overlay without the import builds, and holds the page', async () => {
    writePage();
    const code = await buildClient();
    expect(code).toContain('probe-page');
    expect(code).not.toContain('server-marker');
  }, 60_000);
});
