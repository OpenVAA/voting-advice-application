// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { assertCompiledMessages } from './assertCompiledMessages';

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
  test('an index that exports no message throws, naming the outdir, the plugins and the remedy', () => {
    writeIndex(EMPTY_INDEX);
    expect(() => assertCompiledMessages({ outdir, project })).toThrow(/compiled no message/);
    let message = '';
    try {
      assertCompiledMessages({ outdir, project });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(outdir);
    for (const url of PLUGIN_URLS) expect(message).toContain(url);
    expect(message).toContain('project.inlang/cache');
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
