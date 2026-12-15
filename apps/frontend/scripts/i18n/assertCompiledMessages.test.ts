// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { assertCompiledMessages } from './assertCompiledMessages';

const LOCAL_MODULES = ['./i18n-plugins/plugin-message-format.js', './i18n-plugins/plugin-m-function-matcher.js'];

const PLUGIN_URLS = [
  'https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4/dist/index.js',
  'https://cdn.jsdelivr.net/npm/@inlang/plugin-m-function-matcher@2/dist/index.js'
];

/** The `messages/_index.js` Paraglide writes when the inlang plugins could not be loaded, byte for byte. */
const EMPTY_INDEX = "/* eslint-disable */\n/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */\n";

/** The head of a `message-modules` index, the shape `vite build` writes. */
const MESSAGE_MODULES_INDEX = `${EMPTY_INDEX}export * from './about_content.js'\nexport * from './about_feedback_title.js'\n`;

/** The head of a `locale-modules` index, the shape the dev server and the compile script write. */
const LOCALE_MODULES_INDEX = [
  '/* eslint-disable */',
  'import { getLocale, experimentalStaticLocale } from "../runtime.js"',
  "import * as __en from './en.js'",
  '',
  "/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */",
  'const about_content = /** @type {(inputs?: {}) => LocalizedString} */ ((inputs = {}, options = {}) => {',
  '\tconst locale = experimentalStaticLocale ?? options.locale ?? getLocale()',
  '\treturn __en.about_content(inputs)',
  '});',
  'export { about_content as "about.content" }',
  ''
].join('\n');

let root: string;
let outdir: string;
let project: string;

/** The error `assertCompiledMessages` throws, or an empty string when it does not throw. */
function errorMessage(): string {
  try {
    assertCompiledMessages({ outdir, project });
  } catch (error) {
    return (error as Error).message;
  }
  return '';
}

function writeModules(modules: Array<string>): void {
  fs.writeFileSync(path.join(project, 'settings.json'), JSON.stringify({ baseLocale: 'en', locales: ['en'], modules }));
}

function writeIndex(content: string): void {
  fs.mkdirSync(path.join(outdir, 'messages'), { recursive: true });
  fs.writeFileSync(path.join(outdir, 'messages', '_index.js'), content);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'compiled-messages-'));
  outdir = path.join(root, 'paraglide');
  project = path.join(root, 'project.inlang');
  fs.mkdirSync(project);
  fs.writeFileSync(
    path.join(project, 'settings.json'),
    JSON.stringify({ baseLocale: 'en', locales: ['en'], modules: PLUGIN_URLS })
  );
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('assertCompiledMessages', () => {
  test('with URL modules, an index that exports no message throws, naming the outdir, the plugins and the CDN remedy', () => {
    writeIndex(EMPTY_INDEX);
    expect(() => assertCompiledMessages({ outdir, project })).toThrow(/compiled no message/);
    const message = errorMessage();
    expect(message).toContain(outdir);
    for (const url of PLUGIN_URLS) expect(message).toContain(url);
    expect(message).toContain('Make the plugin URLs reachable');
    expect(message).toContain('project.inlang/cache');
  });

  test('with local modules, an index that exports no message throws, naming the vendored files and the git remedy', () => {
    writeModules(LOCAL_MODULES);
    writeIndex(EMPTY_INDEX);
    expect(() => assertCompiledMessages({ outdir, project })).toThrow(/compiled no message/);
    const message = errorMessage();
    expect(message).toContain(outdir);
    for (const entry of LOCAL_MODULES) expect(message).toContain(path.resolve(root, entry));
    expect(message).toContain('vendored plugin bundles are missing or unreadable');
    expect(message).toContain('git restore --source=HEAD -- apps/frontend/i18n-plugins/');
    expect(message).toContain('apps/frontend/i18n-plugins/PROVENANCE.json');
    expect(message).not.toContain('Make the plugin URLs reachable');
  });

  test('a missing index throws', () => {
    expect(() => assertCompiledMessages({ outdir, project })).toThrow(/compiled no message/);
  });

  test('an index whose only export is empty throws', () => {
    writeIndex(`${EMPTY_INDEX}export {}\n`);
    expect(() => assertCompiledMessages({ outdir, project })).toThrow(/compiled no message/);
  });

  test('a message-modules index with messages passes', () => {
    writeIndex(MESSAGE_MODULES_INDEX);
    expect(() => assertCompiledMessages({ outdir, project })).not.toThrow();
  });

  test('a locale-modules index with messages passes', () => {
    writeIndex(LOCALE_MODULES_INDEX);
    expect(() => assertCompiledMessages({ outdir, project })).not.toThrow();
  });
});
