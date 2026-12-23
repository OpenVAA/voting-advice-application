import { fontFamilyStack, themeDeclarations } from '@openvaa/app-shared';
import type { FontFallbackFace, ResolvedTheme } from '@openvaa/app-shared';
import type { ResolvedFont, ResolvedFontFace } from '#lib/contexts/app/appCustomization.type.ts';

/**
 * The selector of the light palette and `--font-base`: the root, and any element with `data-theme='light'` of its own, such as a light preview in a dark page. Its specificity (0,2,0) beats the unlayered `:root,[data-theme='light']` rule of `app.css` (0,1,0), which the page head places after the project theme, and the layered daisyUI and Tailwind rules.
 */
export const LIGHT_SELECTOR = ":root:root,[data-theme='light'][data-theme='light']";

/**
 * The selector of the dark palette on any element with `data-theme='dark'`, the root or one inside the page. Its specificity (0,2,0) beats the unlayered `[data-theme='dark']` rule of `app.css` (0,1,0), and the rule comes after the light one, which it ties on the root.
 */
export const DARK_SELECTOR = "[data-theme='dark'][data-theme='dark']";

/**
 * The selector of the dark palette inside `@media (prefers-color-scheme: dark)` when no theme is set. Its specificity (0,3,0) beats the `:root:not([data-theme])` rule of `app.css` (0,2,0) and the light rule.
 */
export const PREFERS_DARK_ROOT_SELECTOR = ':root:root:not([data-theme])';

/**
 * Options of {@link projectThemeCss}.
 */
export type ProjectThemeCssOptions = {
  /** The project's palette in both schemes. */
  theme?: ResolvedTheme;
  /** The project's font. */
  font?: ResolvedFont;
};

/**
 * Build the CSS text of a project's theme and font, for an inline `<style>` in the page head.
 *
 * A theme writes the variables of `themeDeclarations` for both schemes, so a light override never applies in dark mode. The palettes also reach an element with a `data-theme` of its own, which `app.css` would otherwise give the built-in palette. A font sets `--font-base` in the light rule, which also holds in dark mode; an uploaded font adds one `@font-face` per face and a local fallback face sized to its metrics.
 *
 * The text is spliced from the theme's hex values, the schema-restricted family names and the storage URLs built from the schema-restricted asset paths, and from nothing else. As a guard, a `<` anywhere in the text throws, so the text can never close its `<style>` element.
 * @param options - The theme and the font.
 * @returns The CSS, or the empty string when there is neither a theme nor a font.
 * @throws When the text contains `<`.
 */
export function projectThemeCss({ theme, font }: ProjectThemeCssOptions): string {
  if (!theme && !font) return '';
  const light = theme ? themeDeclarations(theme.light) : [];
  if (font)
    light.push([
      '--font-base',
      fontFamilyStack(font.family, font.style, font.source === 'upload' ? font.fallback.family : undefined)
    ]);
  let css = rule(LIGHT_SELECTOR, light);
  if (theme) {
    const dark = themeDeclarations(theme.dark);
    css += rule(DARK_SELECTOR, dark);
    css += `@media (prefers-color-scheme: dark){${rule(PREFERS_DARK_ROOT_SELECTOR, dark)}}`;
  }
  if (font?.source === 'upload') {
    for (const face of font.faces) css += fontFace(font.family, face);
    css += fallbackFontFace(font.fallback);
  }
  if (css.includes('<')) throw new Error('projectThemeCss: unexpected "<" in the project theme CSS');
  return css;
}

/**
 * The `@font-face` rule of one uploaded face.
 * @param family - The family the face is declared under.
 * @param face - The face.
 * @returns The rule.
 */
function fontFace(family: string, { url, weight, italic }: ResolvedFontFace): string {
  const weightValue = typeof weight === 'number' ? `${weight}` : `${weight.min} ${weight.max}`;
  return `@font-face{font-family:'${family}';src:url("${url}") format("woff2");font-weight:${weightValue};font-style:${italic ? 'italic' : 'normal'};font-display:swap}`;
}

/**
 * The `@font-face` rule of the local face sized to a project font's metrics.
 * @param fallback - The fallback face.
 * @returns The rule.
 */
function fallbackFontFace(fallback: FontFallbackFace): string {
  const sources = fallback.localSources.map((name) => `local('${name}')`).join(',');
  return `@font-face{font-family:'${fallback.family}';src:${sources};size-adjust:${fallback.sizeAdjust}%;ascent-override:${fallback.ascentOverride}%;descent-override:${fallback.descentOverride}%;line-gap-override:${fallback.lineGapOverride}%}`;
}

/**
 * One CSS rule.
 * @param selector - The selector or at-rule.
 * @param declarations - The declarations as name-value pairs.
 * @returns The rule.
 */
function rule(selector: string, declarations: ReadonlyArray<[string, string]>): string {
  return `${selector}{${declarations.map(([name, value]) => `${name}:${value}`).join(';')}}`;
}
