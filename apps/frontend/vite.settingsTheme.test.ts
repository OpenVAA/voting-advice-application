// @vitest-environment node

// The node environment is required: this file imports `vite`, which loads esbuild, and esbuild asserts `new TextEncoder().encode('') instanceof Uint8Array`. Under jsdom the encoder comes from another realm, the assertion fails and the suite does not collect.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mergeSettings, THEME_VARIABLES, ThemeContrastError } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { applyThemeToAppCss, settingsTheme } from './vite.settingsTheme';
// The shipped settings from source: the built `@openvaa/app-shared` carries the checkout's `instance/staticSettings.json` merged in, and these cases assert against the shipped values.
import { staticSettings } from '../../packages/app-shared/src/settings/staticSettings';
import type { DeepPartial, StaticSettings, ThemeColorInput } from '@openvaa/app-shared';
import type { Plugin } from 'vite';

const appCssPath = fileURLToPath(new URL('./src/app.css', import.meta.url));
const appCss = readFileSync(appCssPath, 'utf8');

const SERIF_FALLBACK = "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif";
const EMOJI_FAMILIES = "'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'";

/** A partial settings override whose colour schemes may each be partial too. */
type SettingsOverride = DeepPartial<Omit<StaticSettings, 'colors'>> & {
  colors?: { light?: Partial<ThemeColorInput>; dark?: Partial<ThemeColorInput> };
};

/** The shipped settings with `override` merged over them. */
function withOverride(override: SettingsOverride): StaticSettings {
  return mergeSettings(staticSettings, override) as StaticSettings;
}

/** The lines of `after` that differ from the line at the same index of `before`, which must have as many lines. */
function changedLines(before: string, after: string): Array<string> {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  expect(afterLines).toHaveLength(beforeLines.length);
  return afterLines.filter((line, i) => line !== beforeLines[i]);
}

/** The text of the `@plugin 'daisyui/theme'` block named `theme` in `css`. */
function themeBlock(css: string, theme: 'light' | 'dark'): string {
  const block = css.match(/@plugin 'daisyui\/theme' \{[^}]*\}/g)?.find((b) => b.includes(`name: '${theme}';`));
  if (!block) throw new Error(`no ${theme} theme block`);
  return block;
}

/** The value of `--font-base` in `css`, with its whitespace collapsed. */
function fontBase(css: string): string {
  const match = css.match(/--font-base:([^;]*);/);
  if (!match) throw new Error('no --font-base');
  return match[1].replace(/\s+/g, ' ').trim();
}

/** Run the plugin's `transform` hook, whichever hook form the plugin uses. */
function transform(plugin: Plugin, code: string, id: string): unknown {
  const hook = plugin.transform;
  if (!hook) throw new Error('the plugin has no transform hook');
  const handler = typeof hook === 'function' ? hook : hook.handler;
  return handler.call({} as never, code, id);
}

/** The `--color-*` names declared in a block, in order. */
function colorNames(block: string): Array<string> {
  return [...block.matchAll(/(?<![\w-])(--color-[\w-]+)\s*:/g)].map(([, name]) => name);
}

/** The text of the single rule whose selector list ends with `selector`. */
function selectorBlock(css: string, selector: string): string {
  const blocks = css.match(new RegExp(`${selector.replace(/[[\]()]/g, '\\$&')}\\s*\\{[^}]*\\}`, 'g')) ?? [];
  expect(blocks).toHaveLength(1);
  return blocks[0] ?? '';
}

/** The text of the `:root:not([data-theme])` rule inside `@media (prefers-color-scheme: dark)`. */
function prefersDarkBlock(css: string): string {
  const blocks =
    css.match(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme\]\)\s*\{[^}]*\}\s*\}/g) ?? [];
  expect(blocks).toHaveLength(1);
  return blocks[0] ?? '';
}

const MAPPED_COLORS = Object.values(THEME_VARIABLES).filter((name) => name.startsWith('--color-'));
const MAPPED_CUSTOM = Object.values(THEME_VARIABLES).filter((name) => !name.startsWith('--color-'));

describe('applyThemeToAppCss', () => {
  it('returns app.css byte-for-byte unchanged with the shipped settings', () => {
    expect(applyThemeToAppCss({ css: appCss, settings: staticSettings })).toBe(appCss);
  });

  it('sets a light primary on --color-primary and --color-success of the light theme only', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ colors: { light: { primary: '#123456' } } })
    });
    expect(changedLines(appCss, out)).toEqual(['  --color-primary: #123456;', '  --color-success: #123456;']);
    expect(themeBlock(out, 'light')).toContain('--color-primary: #123456;');
    expect(themeBlock(out, 'dark')).toBe(themeBlock(appCss, 'dark'));
  });

  it('sets a light neutral on the neutral, base-content and light progress colours only', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ colors: { light: { neutral: '#222222' } } })
    });
    expect(changedLines(appCss, out)).toEqual([
      '  --color-neutral: #222222;',
      '  --color-base-content: #222222;',
      '  --progress-color: #222222;',
      '  --progress-label-color: #222222;'
    ]);
    expect(selectorBlock(out, "[data-theme='light']")).toContain('--progress-color: #222222;');
    expect(themeBlock(out, 'dark')).toBe(themeBlock(appCss, 'dark'));
  });

  it('derives the dark ladder and both dark line colours from a dark base-100, leaving light alone', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ colors: { dark: { 'base-100': '#0a0a0a' } } })
    });
    const changed = changedLines(appCss, out);
    expect(changed.map((line) => line.trim().split(':')[0])).toEqual([
      '--color-base-100',
      '--color-base-200',
      '--color-base-300',
      '--line-color',
      '--line-color'
    ]);
    expect(changed[0]).toBe('  --color-base-100: #0a0a0a;');
    expect(themeBlock(out, 'light')).toBe(themeBlock(appCss, 'light'));
    expect(selectorBlock(out, "[data-theme='light']")).toBe(selectorBlock(appCss, "[data-theme='light']"));
  });

  it('writes an override of a derived colour and nothing else', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ colors: { light: { overrides: { 'base-300': '#d6edf0' } } } })
    });
    expect(changedLines(appCss, out)).toEqual(['  --color-base-300: #d6edf0;']);
    expect(themeBlock(out, 'light')).toContain('--color-base-300: #d6edf0;');
  });

  it('writes a dark line-color override into both dark custom blocks', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ colors: { dark: { overrides: { 'line-color': '#abcdef' } } } })
    });
    expect(changedLines(appCss, out)).toEqual(['  --line-color: #abcdef;', '    --line-color: #abcdef;']);
    expect(selectorBlock(out, "[data-theme='dark']")).toContain('--line-color: #abcdef;');
    expect(prefersDarkBlock(out)).toContain('--line-color: #abcdef;');
    expect(selectorBlock(out, "[data-theme='light']")).toContain('--line-color: #d9d9d9;');
  });

  it('throws a ThemeContrastError for settings whose palette fails a contrast pair', () => {
    expect(() =>
      applyThemeToAppCss({ css: appCss, settings: withOverride({ colors: { light: { secondary: '#707070' } } }) })
    ).toThrow(ThemeContrastError);
  });

  it('replaces only the first family of --font-base for a sans font', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ font: { name: 'Open Sans', style: 'sans' } })
    });
    expect(changedLines(appCss, out)).toHaveLength(1);
    expect(fontBase(out)).toBe(fontBase(appCss).replace("'Inter'", "'Open Sans'"));
    expect(fontBase(out).startsWith("'Open Sans', system-ui,")).toBe(true);
  });

  it('writes the serif fallback list followed by the emoji families for a serif font', () => {
    const out = applyThemeToAppCss({
      css: appCss,
      settings: withOverride({ font: { name: 'Merriweather', style: 'serif' } })
    });
    expect(fontBase(out)).toBe(`'Merriweather', ${SERIF_FALLBACK}, ${EMOJI_FAMILIES}`);
    expect(out.replace(/--font-base:[^;]*;/, '')).toBe(appCss.replace(/--font-base:[^;]*;/, ''));
  });

  it('throws naming the declaration and theme when a mapped declaration is missing', () => {
    const drifted = appCss.replace('  --color-accent: #11a8a0;\n', '');
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(/--color-accent.*dark/);
  });

  it('throws naming the declaration and theme when a mapped declaration is duplicated', () => {
    const drifted = appCss.replace(
      '  --color-accent: #11a8a0;\n',
      '  --color-accent: #11a8a0;\n  --color-accent: #11a8a0;\n'
    );
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(/--color-accent.*dark/);
  });

  it('throws naming a --color-* declaration the map does not set', () => {
    const drifted = appCss.replace(
      '  --color-accent: #11a8a0;\n',
      '  --color-accent: #11a8a0;\n  --color-extra: #000000;\n'
    );
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(/--color-extra.*dark/);
  });

  it('throws when a custom declaration is missing from the dark data-theme rule', () => {
    const drifted = appCss.replace("[data-theme='dark'] {\n  --line-color: #272727;\n", "[data-theme='dark'] {\n");
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(/--line-color.*dark/);
  });

  it('throws when a custom declaration is missing from the prefers-dark rule', () => {
    const drifted = appCss.replace(
      ':root:not([data-theme]) {\n    --line-color: #272727;\n',
      ':root:not([data-theme]) {\n'
    );
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(/--line-color.*dark/);
  });

  it('throws when the prefers-dark rule is missing', () => {
    const drifted = appCss.replace('@media (prefers-color-scheme: dark) {', '@media (prefers-contrast: more) {');
    expect(drifted).not.toBe(appCss);
    expect(() => applyThemeToAppCss({ css: drifted, settings: staticSettings })).toThrow(
      /:root:not\(\[data-theme\]\).*prefers-color-scheme: dark/
    );
  });
});

describe('app.css and the theme variable map', () => {
  it.each(['light', 'dark'] as const)(
    'the %s daisyUI block declares exactly the mapped colours, once each',
    (scheme) => {
      const names = colorNames(themeBlock(appCss, scheme));
      expect([...names].sort()).toEqual([...MAPPED_COLORS].sort());
      expect(new Set(names).size).toBe(names.length);
    }
  );

  it.each([
    ["[data-theme='light']", () => selectorBlock(appCss, "[data-theme='light']")],
    ["[data-theme='dark']", () => selectorBlock(appCss, "[data-theme='dark']")],
    ['the prefers-dark rule', () => prefersDarkBlock(appCss)]
  ])('%s declares each custom variable once', (_, block) => {
    for (const name of MAPPED_CUSTOM)
      expect(block().match(new RegExp(`(?<![\\w-])${name}:`, 'g')) ?? []).toHaveLength(1);
  });

  it('places the prefers-dark rule after the dark data-theme rule', () => {
    expect(appCss.indexOf('@media (prefers-color-scheme: dark)')).toBeGreaterThan(
      appCss.indexOf("[data-theme='dark'] {")
    );
  });
});

describe('settingsTheme', () => {
  const settings = withOverride({ colors: { light: { primary: '#123456' } } });
  const plugin = settingsTheme({ appCssPath, settings });

  it('runs before the other plugins', () => {
    expect(plugin.enforce).toBe('pre');
  });

  it('leaves every other module alone', () => {
    expect(transform(plugin, appCss, fileURLToPath(new URL('./src/other.css', import.meta.url)))).toBeUndefined();
  });

  it('transforms the app.css id with and without a query suffix', () => {
    const expected = { code: applyThemeToAppCss({ css: appCss, settings }), map: null };
    expect(transform(plugin, appCss, appCssPath)).toEqual(expected);
    expect(transform(plugin, appCss, `${appCssPath}?direct`)).toEqual(expected);
    expect((expected.code as string).includes('--color-primary: #123456;')).toBe(true);
  });
});
