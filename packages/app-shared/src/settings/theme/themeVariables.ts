import { PALETTE_KEYS } from './themeKeys';
import type { PaletteKey, ResolvedPalette } from './themeKeys';

/**
 * The one map from palette key to the CSS variable it sets, used by both the build-time and the runtime theme. Each key sets exactly one variable and no two keys set the same one, so each variable is declared exactly once per scheme.
 */
export const THEME_VARIABLES: Readonly<Record<PaletteKey, string>> = {
  primary: '--color-primary',
  'primary-content': '--color-primary-content',
  secondary: '--color-secondary',
  'secondary-content': '--color-secondary-content',
  accent: '--color-accent',
  'accent-content': '--color-accent-content',
  neutral: '--color-neutral',
  'neutral-content': '--color-neutral-content',
  'base-100': '--color-base-100',
  'base-200': '--color-base-200',
  'base-300': '--color-base-300',
  'base-content': '--color-base-content',
  info: '--color-info',
  'info-content': '--color-info-content',
  success: '--color-success',
  'success-content': '--color-success-content',
  warning: '--color-warning',
  'warning-content': '--color-warning-content',
  error: '--color-error',
  'error-content': '--color-error-content',
  'line-color': '--line-color',
  'progress-color': '--progress-color',
  'progress-label-color': '--progress-label-color'
};

/**
 * The CSS declarations of one palette.
 * @param palette - A resolved palette.
 * @returns One `[variable, value]` pair per palette key, in {@link PALETTE_KEYS} order.
 */
export function themeDeclarations(palette: ResolvedPalette): Array<[string, string]> {
  return PALETTE_KEYS.map((key) => [THEME_VARIABLES[key], palette[key]]);
}
