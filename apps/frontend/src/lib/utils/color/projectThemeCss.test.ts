// @vitest-environment jsdom
/**
 * `projectThemeCss`, the CSS text of a project's resolved theme and font: the selectors of each scheme, the declarations of the shared variable map, the font faces with their size-matched fallback, and the guard that keeps the text inside its `<style>` element.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deriveTheme, fontFamilyStack, staticSettings, themeDeclarations } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { DARK_SELECTOR, LIGHT_SELECTOR, PREFERS_DARK_ROOT_SELECTOR, projectThemeCss } from './projectThemeCss';
import type { ResolvedTheme } from '@openvaa/app-shared';
import type { ResolvedFont } from '#lib/contexts/app/appCustomization.type.ts';

/** A theme with a primary of its own, its dark scheme derived from the light one. */
const THEME: ResolvedTheme = deriveTheme({ light: { ...staticSettings.colors.light, primary: '#7a1fa2' } });

const UPLOAD_FONT: ResolvedFont = {
  source: 'upload',
  family: 'Brand Sans',
  style: 'sans',
  faces: [
    { url: 'https://storage.example/p/project/branding/a.woff2', weight: 400, italic: false },
    { url: 'https://storage.example/p/project/branding/b.woff2', weight: 700, italic: false },
    { url: 'https://storage.example/p/project/branding/c.woff2', weight: { min: 100, max: 900 }, italic: true }
  ],
  preloadUrl: 'https://storage.example/p/project/branding/a.woff2',
  fallback: {
    family: 'Brand Sans Fallback',
    localSources: ['Arial', 'Liberation Sans', 'Helvetica'],
    sizeAdjust: 107.54,
    ascentOverride: 90.08,
    descentOverride: 22.43,
    lineGapOverride: 0
  }
};

const STYLESHEET_FONT: ResolvedFont = {
  source: 'stylesheet',
  family: 'Hosted Serif',
  style: 'serif',
  stylesheetUrl: 'https://fonts.example/hosted.css'
};

/** The body of the first rule whose selector is exactly `selector`, at the top level or inside `@media`. */
function ruleBody(css: string, selector: string): string {
  const start = css.indexOf(`${selector}{`);
  if (start === -1) throw new Error(`no rule for ${selector}`);
  const bodyStart = start + selector.length + 1;
  return css.slice(bodyStart, css.indexOf('}', bodyStart));
}

/** The declarations of a rule body as name-value pairs. */
function declarations(body: string): Array<[string, string]> {
  return body
    .split(';')
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(':');
      return [declaration.slice(0, colon), declaration.slice(colon + 1)];
    });
}

/** The `@font-face` rule bodies of `css`. */
function fontFaces(css: string): Array<string> {
  return [...css.matchAll(/@font-face\{([^}]*)\}/g)].map((match) => match[1]);
}

/** Each selector of the `app.css` rules that declare `--line-color`, a selector list split into its selectors. */
function lineColorSelectors(): Array<string> {
  const css = readFileSync(join(__dirname, '../../../app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /--line-color\s*:/.test(body))
    .flatMap(([, selectors]) => selectors.split(',').map((selector) => selector.trim()));
}

/**
 * The specificity of a selector made of pseudo-classes and attribute selectors only, as their count; `:not()` counts by its argument.
 * @throws When the selector has any other part.
 */
function specificity(selector: string): number {
  const part = /:[\w-]+|\[[^\]]*\]/g;
  const counted = selector.replaceAll(/:not\(([^)]*)\)/g, '$1');
  if (counted.replaceAll(part, '') !== '') throw new Error(`cannot count the specificity of ${selector}`);
  return counted.match(part)?.length ?? 0;
}

describe('projectThemeCss', () => {
  it('writes the light palette under the light selector, then the dark palette under the data-theme and the prefers-dark selectors', () => {
    const css = projectThemeCss({ theme: THEME });
    expect(declarations(ruleBody(css, LIGHT_SELECTOR))).toEqual(themeDeclarations(THEME.light));
    expect(declarations(ruleBody(css, DARK_SELECTOR))).toEqual(themeDeclarations(THEME.dark));
    expect(declarations(ruleBody(css, PREFERS_DARK_ROOT_SELECTOR))).toEqual(themeDeclarations(THEME.dark));
    const light = css.indexOf(`${LIGHT_SELECTOR}{`);
    const dataTheme = css.indexOf(`${DARK_SELECTOR}{`);
    const media = css.indexOf(`@media (prefers-color-scheme: dark){${PREFERS_DARK_ROOT_SELECTOR}{`);
    expect(light).toBe(0);
    expect(dataTheme).toBeGreaterThan(light);
    expect(media).toBeGreaterThan(dataTheme);
  });

  it('uses the selectors that outrank the unlayered rules of app.css', () => {
    const selectors = lineColorSelectors();
    const prefersDark = selectors.filter((selector) => selector.includes(':not([data-theme])'));
    const dark = selectors.filter((selector) => selector.includes("[data-theme='dark']"));
    const light = selectors.filter((selector) => !prefersDark.includes(selector) && !dark.includes(selector));
    expect(light).not.toHaveLength(0);
    expect(dark).not.toHaveLength(0);
    for (const [projectSelector, appSelectors] of [
      [LIGHT_SELECTOR, light],
      [DARK_SELECTOR, dark],
      [PREFERS_DARK_ROOT_SELECTOR, prefersDark]
    ] as const) {
      const lowest = Math.min(...projectSelector.split(',').map(specificity));
      for (const selector of appSelectors)
        expect(lowest, `${projectSelector} against ${selector}`).toBeGreaterThan(specificity(selector));
    }
  });

  it.each([undefined, 'light', 'dark'])(
    'gives an element with a data-theme of its own the palette it names, on a page whose data-theme is %s',
    (pageTheme) => {
      const page = document.implementation.createHTMLDocument();
      if (pageTheme) page.documentElement.setAttribute('data-theme', pageTheme);
      page.body.innerHTML = '<div data-theme="light"></div><div data-theme="dark"></div><div></div>';
      const [light, dark, plain] = page.body.children;
      const matched = [light, dark, plain].map((element) =>
        [LIGHT_SELECTOR, DARK_SELECTOR, PREFERS_DARK_ROOT_SELECTOR].map((selector) => element.matches(selector))
      );
      expect(matched).toEqual([
        [true, false, false],
        [false, true, false],
        [false, false, false]
      ]);
    }
  );

  it('declares each face of an uploaded font, its size-matched fallback face and --font-base in the light rule', () => {
    const css = projectThemeCss({ theme: THEME, font: UPLOAD_FONT });
    const faces = fontFaces(css);
    expect(faces).toHaveLength(4);
    expect(faces.slice(0, 3)).toEqual([
      'font-family:\'Brand Sans\';src:url("https://storage.example/p/project/branding/a.woff2") format("woff2");font-weight:400;font-style:normal;font-display:swap',
      'font-family:\'Brand Sans\';src:url("https://storage.example/p/project/branding/b.woff2") format("woff2");font-weight:700;font-style:normal;font-display:swap',
      'font-family:\'Brand Sans\';src:url("https://storage.example/p/project/branding/c.woff2") format("woff2");font-weight:100 900;font-style:italic;font-display:swap'
    ]);
    expect(faces[3]).toBe(
      "font-family:'Brand Sans Fallback';src:local('Arial'),local('Liberation Sans'),local('Helvetica');size-adjust:107.54%;ascent-override:90.08%;descent-override:22.43%;line-gap-override:0%"
    );
    const light = declarations(ruleBody(css, LIGHT_SELECTOR));
    expect(light.slice(0, -1)).toEqual(themeDeclarations(THEME.light));
    expect(light.at(-1)).toEqual(['--font-base', fontFamilyStack('Brand Sans', 'sans', 'Brand Sans Fallback')]);
    expect(ruleBody(css, DARK_SELECTOR)).not.toContain('--font-base');
  });

  it('sets --font-base for a stylesheet font and declares no face', () => {
    const css = projectThemeCss({ theme: THEME, font: STYLESHEET_FONT });
    expect(css).not.toContain('@font-face');
    expect(declarations(ruleBody(css, LIGHT_SELECTOR)).at(-1)).toEqual([
      '--font-base',
      fontFamilyStack('Hosted Serif', 'serif')
    ]);
  });

  it('writes only --font-base and the faces for a font without a theme', () => {
    const css = projectThemeCss({ font: UPLOAD_FONT });
    expect(declarations(ruleBody(css, LIGHT_SELECTOR))).toEqual([
      ['--font-base', fontFamilyStack('Brand Sans', 'sans', 'Brand Sans Fallback')]
    ]);
    expect(css).not.toContain(DARK_SELECTOR);
    expect(css).not.toContain('@media');
    expect(css).not.toContain('--color-');
    expect(fontFaces(css)).toHaveLength(4);
  });

  it('returns the empty string without a theme and a font', () => {
    expect(projectThemeCss({})).toBe('');
  });

  it.each([
    ['a theme value', { theme: { ...THEME, light: { ...THEME.light, primary: '#000000</style>' } } }],
    [
      'a face URL',
      {
        font: {
          ...UPLOAD_FONT,
          faces: [{ url: 'https://storage.example/</style><script>', weight: 400, italic: false }]
        } as ResolvedFont
      }
    ]
  ])('throws on a "<" in %s', (_name, input) => {
    expect(() => projectThemeCss(input)).toThrow('projectThemeCss: unexpected "<"');
  });

  it('gives the same text for the same input', () => {
    expect(projectThemeCss({ theme: THEME, font: UPLOAD_FONT })).toBe(
      projectThemeCss({ theme: structuredClone(THEME), font: structuredClone(UPLOAD_FONT) })
    );
  });
});
