// @vitest-environment node

/**
 * The package's build, in two blocks.
 *
 * `instanceStaticSettings` drives the esbuild plugin of `tsup.config.ts` through tsup's programmatic build of `src/index.ts`. `the package build` builds with the package's own config and checks the emitted modules: that a bundler given a voter-like and an admin-like entry keeps the admin-only `orderKeys` code out of the voter entry's chunks, and the question admin schema and interchange code, which the package output holds, out of them too, that the output loads under Node, that the overlay still applies and that the logger is a single module.
 *
 * Each case writes its overlay and output into its own throwaway directory and hands those paths to the build, so nothing here reads or writes the checkout's own `instance/` or `dist/` directory.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';
import { build as viteBuild } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { staticSettings } from './src/settings/staticSettings';
import packageConfig, { instanceStaticSettings } from './tsup.config';
import type { Options } from 'tsup';
import type { Rolldown } from 'vite';

const PACKAGE_DIR = fileURLToPath(new URL('.', import.meta.url));
const ENTRY = fileURLToPath(new URL('./src/index.ts', import.meta.url));
const STATIC_SETTINGS = fileURLToPath(new URL('./src/settings/staticSettings.ts', import.meta.url));

const dirs: Array<string> = [];

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'openvaa-instance-static-settings-'));
  dirs.push(dir);
  return dir;
}

/**
 * Write `contents` as an overlay file in a new directory and answer its path, or a path to a file that does not exist when `contents` is `null`.
 */
function makeOverlay(contents: string | null): string {
  const overlayPath = join(makeDir(), 'staticSettings.json');
  if (contents !== null) writeFileSync(overlayPath, contents, 'utf8');
  return overlayPath;
}

/**
 * The plugin pointed at the overlay at `overlayPath`.
 */
function pluginFor(overlayPath: string): NonNullable<Options['esbuildPlugins']> {
  return [instanceStaticSettings({ overlayPath, staticSettingsPath: STATIC_SETTINGS })];
}

describe('instanceStaticSettings', { timeout: 30_000 }, () => {
  /**
   * Build `src/index.ts` with the given plugins and answer the emitted `index.js`.
   */
  async function buildIndex(esbuildPlugins: NonNullable<Options['esbuildPlugins']>): Promise<string> {
    const outDir = makeDir();
    await build({
      config: false,
      silent: true,
      entry: [ENTRY],
      format: ['esm'],
      sourcemap: false,
      dts: false,
      outDir,
      clean: true,
      esbuildPlugins
    });
    return readFileSync(join(outDir, 'index.js'), 'utf8');
  }

  it('leaves the output byte-identical when the overlay file is missing', async () => {
    const without = await buildIndex([]);
    const withMissing = await buildIndex(pluginFor(makeOverlay(null)));
    expect(withMissing).toBe(without);
  });

  it('inlines the merged settings when the overlay is valid', async () => {
    const output = await buildIndex(pluginFor(makeOverlay('{ "admin": { "email": "overlay@example.org" } }')));
    expect(output).toContain('overlay@example.org');
    expect(output).not.toContain(staticSettings.admin.email);
  });

  it('fails the build on an unknown key', async () => {
    await expect(buildIndex(pluginFor(makeOverlay('{ "colours": {} }')))).rejects.toThrow(/Unrecognized key/);
  });

  it('fails the build on invalid JSON, naming the file', async () => {
    await expect(buildIndex(pluginFor(makeOverlay('{ "admin": ')))).rejects.toThrow(
      /instance\/staticSettings\.json is not valid JSON/
    );
  });
});

describe('the package build', { timeout: 60_000 }, () => {
  /** A literal only the `orderKeys` module contains. */
  const ORDER_KEYS_MARKER = 'The stored rows repeat an id.';

  /** A literal only `questionAdmin.schema.ts` contains. */
  const QUESTION_ADMIN_MARKER = 'organization_count';

  /** A literal only `questionInterchange.schema.ts` contains. */
  const QUESTION_INTERCHANGE_MARKER = 'openvaa-questions';

  /**
   * The package's own tsup options.
   */
  function ownConfig(): Options {
    expect(typeof packageConfig).toBe('object');
    expect(Array.isArray(packageConfig)).toBe(false);
    return packageConfig as Options;
  }

  /**
   * Resolve one entry pattern of the package config against the package directory, keeping a leading `!`.
   */
  function resolveEntry(pattern: string): string {
    const negated = pattern.startsWith('!');
    const body = negated ? pattern.slice(1) : pattern;
    const resolved = isAbsolute(body) ? body : join(PACKAGE_DIR, body);
    return negated ? `!${resolved}` : resolved;
  }

  /**
   * Build the package with its own config into a new directory, with `esbuildPlugins` replacing the config's own when given, and answer the directory.
   */
  async function buildPackage(esbuildPlugins?: NonNullable<Options['esbuildPlugins']>): Promise<string> {
    const config = ownConfig();
    const entry = config.entry;
    expect(Array.isArray(entry)).toBe(true);
    const outDir = makeDir();
    await build({
      ...config,
      config: false,
      silent: true,
      dts: false,
      sourcemap: false,
      outDir,
      clean: true,
      entry: (entry as Array<string>).map(resolveEntry),
      ...(esbuildPlugins ? { esbuildPlugins } : {})
    });
    return outDir;
  }

  /**
   * Every emitted `.js` file under `dir`, keyed by its path relative to `dir`.
   */
  function emittedFiles(dir: string): Map<string, string> {
    const files = new Map<string, string>();
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
      const path = join(entry.parentPath, entry.name);
      files.set(relative(dir, path), readFileSync(path, 'utf8'));
    }
    return files;
  }

  /**
   * The code of every chunk an entry loads: its own chunk and every chunk reachable through static imports.
   */
  function closureCode(chunks: Array<Rolldown.OutputChunk>, name: string): string {
    const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
    const start = chunks.find((chunk) => chunk.isEntry && chunk.name === name);
    expect(start, `entry chunk ${name}`).toBeDefined();
    const seen = new Set<string>();
    const queue = [start as Rolldown.OutputChunk];
    let code = '';
    while (queue.length) {
      const chunk = queue.pop() as Rolldown.OutputChunk;
      if (seen.has(chunk.fileName)) continue;
      seen.add(chunk.fileName);
      code += chunk.code;
      for (const imported of chunk.imports) {
        const next = byFileName.get(imported);
        if (next) queue.push(next);
      }
    }
    return code;
  }

  it('keeps the orderKeys and question admin and interchange code out of the chunks of an entry that does not import it', async () => {
    const outDir = await buildPackage();
    const probeDir = makeDir();
    const indexPath = join(outDir, 'index.js');
    const voter = join(probeDir, 'voter.js');
    const admin = join(probeDir, 'admin.js');
    writeFileSync(
      voter,
      `import { log, staticSettings } from ${JSON.stringify(indexPath)};\nlog.info(staticSettings.supportedLocales.map((l) => l.code).join());\n`,
      'utf8'
    );
    writeFileSync(
      admin,
      `import { orderKeyMoves } from ${JSON.stringify(indexPath)};\nconsole.log(orderKeyMoves([], []));\n`,
      'utf8'
    );
    const result = await viteBuild({
      configFile: false,
      logLevel: 'silent',
      root: probeDir,
      build: {
        write: false,
        minify: false,
        outDir: join(probeDir, 'out'),
        rollupOptions: {
          input: { voter, admin },
          external: [/^zod/, /^@openvaa\//]
        }
      }
    });
    const outputs = (Array.isArray(result) ? result : [result]) as Array<Rolldown.RolldownOutput>;
    const chunks = outputs
      .flatMap((output) => output.output)
      .filter((item): item is Rolldown.OutputChunk => item.type === 'chunk');
    const packageCode = [...emittedFiles(outDir).values()].join('\n');
    expect(closureCode(chunks, 'admin')).toContain(ORDER_KEYS_MARKER);
    const voterCode = closureCode(chunks, 'voter');
    for (const marker of [ORDER_KEYS_MARKER, QUESTION_ADMIN_MARKER, QUESTION_INTERCHANGE_MARKER]) {
      expect(packageCode).toContain(marker);
      expect(voterCode).not.toContain(marker);
    }
  });

  it('emits only Node-resolvable ESM', async () => {
    const files = emittedFiles(await buildPackage());
    expect(files.has('index.js')).toBe(true);
    const specifier = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']*)["']/g;
    for (const [name, code] of files) {
      expect(code, name).not.toMatch(/\brequire\(/);
      for (const match of code.matchAll(specifier)) expect(match[1], `${name}: ${match[1]}`).toMatch(/\.js$/);
    }
  });

  it('applies the instance overlay to the static settings', async () => {
    const overlaid = [
      ...emittedFiles(
        await buildPackage(pluginFor(makeOverlay('{ "admin": { "email": "overlay@example.org" } }')))
      ).values()
    ].join('\n');
    expect(overlaid).toContain('overlay@example.org');
    expect(overlaid).not.toContain(staticSettings.admin.email);
    const shipped = [...emittedFiles(await buildPackage(pluginFor(makeOverlay(null)))).values()].join('\n');
    expect(shipped).toContain(staticSettings.admin.email);
  });

  it('defines the logger configuration in exactly one emitted file', async () => {
    const files = emittedFiles(await buildPackage());
    const defining = [...files].filter(([, code]) => /\bfunction configureLogger\b/.test(code)).map(([name]) => name);
    expect(defining).toHaveLength(1);
  });
});
