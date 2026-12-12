/**
 * The one map from palette key to CSS variable, and the declarations it produces.
 */

import { describe, expect, it } from 'vitest';
import { PALETTE_KEYS } from './themeKeys';
import { THEME_VARIABLES, themeDeclarations } from './themeVariables';
import type { PaletteKey, ResolvedPalette } from './themeKeys';

describe('THEME_VARIABLES', () => {
  it('maps exactly the palette keys', () => {
    expect(Object.keys(THEME_VARIABLES).sort()).toEqual([...PALETTE_KEYS].sort());
    expect(PALETTE_KEYS).toHaveLength(23);
  });

  it('sets each variable once', () => {
    const variables = Object.values(THEME_VARIABLES);
    expect(new Set(variables).size).toBe(variables.length);
  });

  it('sets twenty daisyUI colours and the three custom variables', () => {
    const variables = Object.values(THEME_VARIABLES);
    expect(variables.filter((variable) => variable.startsWith('--color-'))).toHaveLength(20);
    expect(variables.filter((variable) => !variable.startsWith('--color-')).sort()).toEqual([
      '--line-color',
      '--progress-color',
      '--progress-label-color'
    ]);
  });
});

describe('themeDeclarations', () => {
  it('returns one declaration per key in palette order', () => {
    const palette = Object.fromEntries(
      PALETTE_KEYS.map((key, i) => [key, `#${i.toString(16).padStart(6, '0')}`])
    ) as Record<PaletteKey, string> as ResolvedPalette;
    const declarations = themeDeclarations(palette);
    expect(declarations).toHaveLength(23);
    expect(declarations.map(([variable]) => variable)).toEqual(PALETTE_KEYS.map((key) => THEME_VARIABLES[key]));
    expect(declarations.map(([, value]) => value)).toEqual(PALETTE_KEYS.map((key) => palette[key]));
  });
});
