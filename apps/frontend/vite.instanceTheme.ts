import { resolve } from 'node:path';
import { deriveTheme, THEME_VARIABLES, themeDeclarations } from '@openvaa/app-shared';
import type { StaticSettings, ThemeScheme } from '@openvaa/app-shared';
import type { Plugin } from 'vite';

/** The settings the theme transform reads. */
type ThemeSettings = Pick<StaticSettings, 'colors' | 'font'>;

/** The prefix of the daisyUI colour variables, which live in the `@plugin 'daisyui/theme'` blocks. */
const DAISYUI_PREFIX = '--color-';

/** The selector of the rule holding the dark custom variables when the system prefers dark and no theme is set, the condition daisyUI's `prefersdark` theme applies under. */
const PREFERS_DARK_ROOT = ':root:not([data-theme])';

/** The fallback families written after the first family of `--font-base` for a serif font, before the emoji families. */
const SERIF_FALLBACK = "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif, ";

/** The first emoji family of `--font-base`, where its fallback list ends. */
const FIRST_EMOJI_FAMILY = "'Apple Color Emoji'";

/** A span of text in a string. */
type Span = { start: number; end: number };

/**
 * Options of {@link applyThemeToAppCss}.
 */
export type ApplyThemeToAppCssOptions = {
  /** The text of `app.css`. */
  css: string;
  /** The settings whose colours and font are written into the CSS. */
  settings: ThemeSettings;
};

/**
 * Write the theme derived from `settings.colors` and the font of `settings` into the text of `app.css`.
 *
 * The palette of each scheme comes from `deriveTheme` and is written through `THEME_VARIABLES`: the `--color-*` variables into the scheme's `@plugin 'daisyui/theme'` block, and the custom variables into its `[data-theme='<scheme>']` rule and, for the dark scheme, also into the `:root:not([data-theme])` rule of the `@media (prefers-color-scheme: dark)` block. The font's family and fallback list are written into `--font-base`.
 *
 * Only the value of a known declaration is replaced, so with settings whose derived palette equals the literals in `app.css` the result is the input unchanged. Each mapped declaration must occur exactly once in each of its blocks, and a daisyUI block may declare no `--color-*` variable outside the map; otherwise the function throws, naming the declaration and the scheme, so a change to `app.css` that the transform no longer understands fails the build. The font name is spliced in as it is: the function relies on `StaticSettingsSchema` having validated it against its character set.
 * @param options - The CSS and the settings.
 * @returns The CSS with the settings' values written in.
 * @throws A `ThemeContrastError` when the derived palette fails a contrast pair.
 */
export function applyThemeToAppCss({ css, settings }: ApplyThemeToAppCssOptions): string {
  const theme = deriveTheme(settings.colors);
  let out = css;
  for (const scheme of ['light', 'dark'] as const) {
    const declarations = themeDeclarations(theme[scheme]);
    const daisyui = declarations.filter(([name]) => name.startsWith(DAISYUI_PREFIX));
    const custom = declarations.filter(([name]) => !name.startsWith(DAISYUI_PREFIX));
    const block = findThemeBlock(out, scheme);
    assertOnlyMapped(out.slice(block.start, block.end), scheme);
    out = replaceInBlock({ css: out, block, scheme, values: daisyui });
    out = replaceInBlock({
      css: out,
      block: findSelectorBlock(out, `[data-theme='${scheme}']`, scheme),
      scheme,
      values: custom
    });
    if (scheme === 'dark') out = replaceInBlock({ css: out, block: findPrefersDarkBlock(out), scheme, values: custom });
  }
  return applyFont(out, settings.font);
}

/**
 * Options of {@link instanceTheme}.
 */
export type InstanceThemeOptions = {
  /** The absolute path of `app.css`, the only module the plugin transforms. */
  appCssPath: string;
  /** The settings whose colours and font are written into `app.css`. */
  settings: ThemeSettings;
};

/**
 * A Vite plugin that writes the colours and font of the merged static settings into `app.css` with {@link applyThemeToAppCss}. It is `enforce: 'pre'` and must be listed before Tailwind, so that the DaisyUI themes are compiled from the transformed text.
 * @param options - The path of `app.css` and the settings.
 * @returns The Vite plugin.
 */
export function instanceTheme({ appCssPath, settings }: InstanceThemeOptions): Plugin {
  const target = resolve(appCssPath);
  return {
    name: 'openvaa:instance-theme',
    enforce: 'pre',
    transform(code, id) {
      if (resolve(id.split('?')[0]) !== target) return undefined;
      return { code: applyThemeToAppCss({ css: code, settings }), map: null };
    }
  };
}

/**
 * Require every `--color-*` declaration of a daisyUI theme block to be one the map sets.
 * @param body - The block body.
 * @param scheme - The scheme, for the error message.
 */
function assertOnlyMapped(body: string, scheme: ThemeScheme): void {
  const mapped = new Set(Object.values(THEME_VARIABLES));
  for (const [, name] of body.matchAll(/(?<![\w-])(--color-[\w-]+)\s*:/g))
    if (!mapped.has(name))
      throw new Error(
        `app.css declares ${name} in the '${scheme}' theme, which the theme variable map does not set: add it to THEME_VARIABLES or remove it`
      );
}

/**
 * Find the body of the single `:root:not([data-theme])` rule inside a `@media (prefers-color-scheme: dark)` block.
 * @param css - The CSS to search.
 * @returns The span of the rule body.
 */
function findPrefersDarkBlock(css: string): Span {
  const blocks = [
    ...css.matchAll(
      new RegExp(
        `(@media \\(prefers-color-scheme: dark\\)\\s*\\{\\s*${escapeRegExp(PREFERS_DARK_ROOT)}\\s*\\{)([^}]*)\\}`,
        'g'
      )
    )
  ];
  if (blocks.length !== 1)
    throw new Error(
      `app.css must have exactly one ${PREFERS_DARK_ROOT} rule inside @media (prefers-color-scheme: dark) for the 'dark' theme, found ${blocks.length}`
    );
  const start = (blocks[0].index ?? 0) + blocks[0][1].length;
  return { start, end: start + blocks[0][2].length };
}

/**
 * Find the body of the single `@plugin 'daisyui/theme'` block named `theme`.
 * @param css - The CSS to search.
 * @param theme - The theme name.
 * @returns The span of the block body.
 */
function findThemeBlock(css: string, theme: ThemeScheme): Span {
  const blocks = [...css.matchAll(/@plugin 'daisyui\/theme' \{([^}]*)\}/g)].filter((m) =>
    m[1].includes(`name: '${theme}';`)
  );
  if (blocks.length !== 1)
    throw new Error(`app.css must have exactly one DaisyUI theme block named '${theme}', found ${blocks.length}`);
  return bodySpan(blocks[0]);
}

/**
 * Find the body of the single rule whose selector list ends with `selector`.
 * @param css - The CSS to search.
 * @param selector - The last selector of the rule.
 * @param theme - The theme the rule belongs to, for the error message.
 * @returns The span of the rule body.
 */
function findSelectorBlock(css: string, selector: string, theme: ThemeScheme): Span {
  const blocks = [...css.matchAll(new RegExp(`${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, 'g'))];
  if (blocks.length !== 1)
    throw new Error(`app.css must have exactly one ${selector} block for the '${theme}' theme, found ${blocks.length}`);
  return bodySpan(blocks[0]);
}

/**
 * The span of the first capture group of a block match.
 * @param match - A match whose first group is the block body and ends one character before the match.
 * @returns The span of the body.
 */
function bodySpan(match: RegExpExecArray | RegExpMatchArray): Span {
  const end = (match.index ?? 0) + match[0].length - 1;
  return { start: end - match[1].length, end };
}

/**
 * Replace the values of declarations inside one block, requiring each declaration to occur exactly once there.
 * @param options - The CSS, the block span, the scheme for error messages, and the declaration values.
 * @returns The CSS with the values replaced.
 */
function replaceInBlock({
  css,
  block,
  scheme,
  values
}: {
  css: string;
  block: Span;
  scheme: ThemeScheme;
  values: ReadonlyArray<[string, string]>;
}): string {
  let body = css.slice(block.start, block.end);
  for (const [name, value] of values) {
    const matches = [...body.matchAll(new RegExp(`(?<![\\w-])${escapeRegExp(name)}:\\s*([^;]*);`, 'g'))];
    if (matches.length !== 1)
      throw new Error(
        `app.css must declare ${name} exactly once in each '${scheme}' theme block, found ${matches.length}: the instance theme transform cannot set it`
      );
    const [match] = matches;
    const valueEnd = (match.index ?? 0) + match[0].length - 1;
    const valueStart = valueEnd - match[1].length;
    if (match[1] === value) continue;
    body = body.slice(0, valueStart) + value + body.slice(valueEnd);
  }
  return css.slice(0, block.start) + body + css.slice(block.end);
}

/**
 * Write the font family name, and for a serif font the serif fallback list, into the single `--font-base` declaration.
 * @param css - The CSS.
 * @param font - The font settings.
 * @returns The CSS with `--font-base` updated.
 */
function applyFont(css: string, font: ThemeSettings['font']): string {
  const matches = [...css.matchAll(/(?<![\w-])--font-base:([^;]*);/g)];
  if (matches.length !== 1) throw new Error(`app.css must declare --font-base exactly once, found ${matches.length}`);
  const [match] = matches;
  const valueStart = (match.index ?? 0) + match[0].length - 1 - match[1].length;
  const value = match[1];
  const family = value.match(/'[^']*'/);
  if (!family || family.index === undefined)
    throw new Error('app.css --font-base must start with a quoted family name');
  const familyEnd = family.index + family[0].length;
  let rest = value.slice(familyEnd);
  if (font.style === 'serif') {
    const emoji = rest.indexOf(FIRST_EMOJI_FAMILY);
    if (emoji === -1)
      throw new Error(`app.css --font-base must end with the emoji families from ${FIRST_EMOJI_FAMILY}`);
    rest = `, ${SERIF_FALLBACK}${rest.slice(emoji)}`;
  }
  const newValue = `${value.slice(0, family.index)}'${font.name}'${rest}`;
  if (newValue === value) return css;
  return css.slice(0, valueStart) + newValue + css.slice(valueStart + value.length);
}

/**
 * Escape `text` for use as a literal inside a regular expression.
 * @param text - The literal text.
 * @returns The escaped text.
 */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
