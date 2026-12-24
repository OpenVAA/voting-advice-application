/**
 * The theme input schema: the six brand colours per scheme, an optional tint and overrides of derived colours, strict and hex-only.
 */

import { describe, expect, it } from 'vitest';
import { ThemeColorInputSchema, ThemeInputSchema } from './themeInput.schema';

const LIGHT = {
  primary: '#2546a8',
  secondary: '#666666',
  accent: '#0a716b',
  neutral: '#333333',
  'base-100': '#ffffff',
  warning: '#a82525'
};

const DARK = {
  primary: '#6887e3',
  secondary: '#8c8c8c',
  accent: '#11a8a0',
  neutral: '#cccccc',
  'base-100': '#000000',
  warning: '#e16060'
};

describe('ThemeColorInputSchema', () => {
  it.each([
    ['light', LIGHT],
    ['dark', DARK],
    ['light with tint', { ...LIGHT, tint: '#d1ebee' }],
    ['light with overrides', { ...LIGHT, overrides: { 'base-300': '#c8e4e8', 'primary-content': '#ffffff' } }]
  ])('accepts %s', (_, input) => {
    expect(ThemeColorInputSchema.safeParse(input).success).toBe(true);
  });

  it('refuses an unknown key', () => {
    const result = ThemeColorInputSchema.safeParse({ ...LIGHT, 'base-200': '#eeeeee' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/Unrecognized key/);
  });

  it.each(['red', '#fff', '#12345g'])('refuses the colour %j', (value) => {
    expect(ThemeColorInputSchema.safeParse({ ...LIGHT, primary: value }).success).toBe(false);
  });

  it('lowercases every colour', () => {
    const upper = {
      ...LIGHT,
      primary: '#ABCDEF',
      tint: '#D1EBEE',
      overrides: { 'base-300': '#C8E4E8' }
    };
    expect(ThemeColorInputSchema.parse(upper)).toEqual({
      ...LIGHT,
      primary: '#abcdef',
      tint: '#d1ebee',
      overrides: { 'base-300': '#c8e4e8' }
    });
  });

  it('refuses an override of a brand input', () => {
    const result = ThemeColorInputSchema.safeParse({ ...LIGHT, overrides: { primary: '#000000' } });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['overrides']);
  });
});

describe('ThemeInputSchema', () => {
  it('accepts the light scheme alone', () => {
    expect(ThemeInputSchema.safeParse({ light: LIGHT }).success).toBe(true);
  });

  it('accepts both schemes', () => {
    expect(ThemeInputSchema.safeParse({ light: LIGHT, dark: DARK }).success).toBe(true);
  });

  it('refuses a missing light scheme', () => {
    expect(ThemeInputSchema.safeParse({ dark: DARK }).success).toBe(false);
  });
});
