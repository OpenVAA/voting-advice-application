// @vitest-environment node

/**
 * Every `font-*` utility class used under `src/` has a utility in the theme.
 *
 * The `@theme` block of `src/app.css` clears Tailwind's default font weights and families and declares its own, so a class such as `font-medium` or `font-mono` generates no CSS and the element keeps its inherited font. The allowed names are read from that block (`--font-weight-<name>` and `--font-<name>`), so declaring a weight or a family in the theme is the one way to allow its class. Every `.svelte`, `.ts` and `.css` file under `src/` is scanned, except the generated Paraglide messages, and each offending class is listed as `path:line class`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const appRoot = fileURLToPath(new URL('.', import.meta.url));
const srcRoot = join(appRoot, 'src');
const appCss = readFileSync(join(srcRoot, 'app.css'), 'utf8');

/** Directories under `src/` holding generated code. */
const EXCLUDED_DIRECTORIES = [join(srcRoot, 'lib', 'paraglide')];

const SCANNED_EXTENSIONS = ['.svelte', '.ts', '.css'];

/**
 * A `font-<name>` class token. A token preceded by a word character or a hyphen is part of a longer name (`--font-base`), one followed by a colon is a CSS property (`font-variant-emoji:`), and `font-[…]` is an arbitrary value with no theme utility to check. A token naming a CSS property or at-rule is skipped by {@link isCssName}.
 */
const FONT_CLASS = /(?<![\w-])!?font-([a-z0-9]+(?:-[a-z0-9]+)*)(?![\w-]|\s*:|\[)/g;

/** What follows `font-` in the names of CSS properties, descriptors and at-rules, which are no utility classes. */
const CSS_FONT_NAMES = new Set([
  'family',
  'size',
  'weight',
  'style',
  'face',
  'src',
  'display',
  'stretch',
  'kerning',
  'variant',
  'feature-settings',
  'variation-settings',
  'optical-sizing',
  'size-adjust',
  'synthesis',
  'palette'
]);

/**
 * The names the theme declares a font utility for.
 * @param css - The stylesheet holding the `@theme` block.
 * @returns The weight and family names, without the `--font-weight-` or `--font-` prefix.
 */
function themeFontNames(css: string): Set<string> {
  const start = css.indexOf('@theme {');
  if (start === -1) throw new Error('app.css has no `@theme {` block');
  let depth = 0;
  let end = start;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  const block = css.slice(start, end);
  const names = new Set<string>();
  for (const [, name] of block.matchAll(/--font-weight-([a-z0-9-]+)\s*:/g)) names.add(name);
  for (const [, name] of block.matchAll(/--font-(?!weight-)([a-z0-9-]+)\s*:/g)) names.add(name);
  return names;
}

/**
 * Whether `font-<name>` is a name of CSS itself, such as `font-size` or `font-variant-emoji`.
 * @param name - The part after `font-`.
 * @returns `true` for a CSS name.
 */
function isCssName(name: string): boolean {
  return CSS_FONT_NAMES.has(name) || name.startsWith('variant-');
}

/**
 * The `font-*` class names in a text, with their line numbers.
 * @param text - The source text.
 * @returns One entry per token.
 */
function fontClasses(text: string): Array<{ line: number; name: string }> {
  return text
    .split('\n')
    .flatMap((content, index) => [...content.matchAll(FONT_CLASS)].map(([, name]) => ({ line: index + 1, name })))
    .filter(({ name }) => !isCssName(name));
}

/**
 * Every scanned source file under a directory.
 * @param directory - The directory to walk.
 * @returns Absolute file paths.
 */
function sourceFiles(directory: string): Array<string> {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return EXCLUDED_DIRECTORIES.includes(path) ? [] : sourceFiles(path);
    return SCANNED_EXTENSIONS.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
  });
}

describe('font utility classes', () => {
  it('reads the allowed names from the theme', () => {
    const names = themeFontNames(appCss);
    expect(names).toContain('normal');
    expect(names).toContain('bold');
    expect(names).not.toContain('*');
  });

  it('finds a class token and ignores a CSS property', () => {
    expect(fontClasses('<h3 class="text-lg font-semibold">')).toEqual([{ line: 1, name: 'semibold' }]);
    expect(fontClasses('<span style="font-variant-emoji: emoji;">')).toEqual([]);
    expect(fontClasses('font-family: var(--font-base);')).toEqual([]);
    expect(fontClasses('class="font-[650]"')).toEqual([]);
    expect(fontClasses("const property = 'font-weight';")).toEqual([]);
    expect(fontClasses('// The font-size follows the body.')).toEqual([]);
  });

  it('uses no font class the theme does not declare', () => {
    const allowed = themeFontNames(appCss);
    const files = sourceFiles(srcRoot);
    expect(files.length).toBeGreaterThan(100);
    const offenders = files.flatMap((file) =>
      fontClasses(readFileSync(file, 'utf8'))
        .filter(({ name }) => !allowed.has(name))
        .map(({ line, name }) => `${relative(appRoot, file)}:${line} font-${name}`)
    );
    expect(
      offenders,
      'These classes generate no CSS. Use `font-normal` or `font-bold`, or declare the weight or family in the `@theme` block of `src/app.css`.'
    ).toEqual([]);
  });
});
