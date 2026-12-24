import { DERIVED_KEYS, staticSettings, THEME_INPUT_KEYS } from '@openvaa/app-shared';
import { describe, expect, test } from 'vitest';
import { overrideFieldName, themeFieldName, themeFormValues, themeInputFromFields } from './themeForm';
import type { ThemeInput } from '@openvaa/app-shared';

const LIGHT = {
  primary: '#6B2D7A',
  secondary: '#555555',
  accent: '#0A716B',
  neutral: '#333333',
  'base-100': '#FFFFFF',
  warning: '#A82525'
};

const DARK = {
  primary: '#C9A0D6',
  secondary: '#999999',
  accent: '#11A8A0',
  neutral: '#CCCCCC',
  'base-100': '#000000',
  warning: '#E16060'
};

function schemeFields(scheme: 'light' | 'dark', colours: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(colours).map(([key, value]) => [`${scheme}.${key}`, value]));
}

function lowercased(colours: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(colours).map(([key, value]) => [key, value.toLowerCase()]));
}

describe('themeFieldName and overrideFieldName', () => {
  test('name a brand field and an override field by scheme and key', () => {
    expect(themeFieldName('light', 'base-100')).toBe('light.base-100');
    expect(themeFieldName('dark', 'tint')).toBe('dark.tint');
    expect(overrideFieldName('dark', 'primary-content')).toBe('dark.overrides.primary-content');
  });
});

describe('themeInputFromFields', () => {
  test('a derived dark scheme yields the six light inputs, lowercased, and nothing else', () => {
    const result = themeInputFromFields({
      darkMode: 'derived',
      ...schemeFields('light', LIGHT),
      'light.tint': '',
      'light.overrides.primary-content': '',
      ...schemeFields('dark', DARK)
    });
    expect(result).toEqual({ type: 'ok', input: { light: lowercased(LIGHT) } });
  });

  test('a custom dark scheme yields the dark inputs too', () => {
    const result = themeInputFromFields({
      darkMode: 'custom',
      ...schemeFields('light', LIGHT),
      ...schemeFields('dark', DARK)
    });
    expect(result).toEqual({ type: 'ok', input: { light: lowercased(LIGHT), dark: lowercased(DARK) } });
  });

  test('a custom dark scheme with an empty dark field names that field as required', () => {
    const result = themeInputFromFields({
      darkMode: 'custom',
      ...schemeFields('light', LIGHT),
      ...schemeFields('dark', { ...DARK, accent: '' })
    });
    expect(result).toEqual({ type: 'invalid', fields: { 'dark.accent': 'required' } });
  });

  test('an absent dark mode field is read as derived', () => {
    const result = themeInputFromFields({ ...schemeFields('light', LIGHT) });
    expect(result).toEqual({ type: 'ok', input: { light: lowercased(LIGHT) } });
  });

  test('an empty required light field is required and a non-hex value is an invalid colour', () => {
    const result = themeInputFromFields({
      darkMode: 'derived',
      ...schemeFields('light', { ...LIGHT, primary: '', 'base-100': 'white' }),
      'light.tint': '#12345',
      'light.overrides.base-200': 'red'
    });
    expect(result).toEqual({
      type: 'invalid',
      fields: {
        'light.primary': 'required',
        'light.base-100': 'invalidColor',
        'light.tint': 'invalidColor',
        'light.overrides.base-200': 'invalidColor'
      }
    });
  });

  test('a tint and non-empty override fields are carried, and an unknown override key is ignored', () => {
    const result = themeInputFromFields({
      darkMode: 'derived',
      ...schemeFields('light', LIGHT),
      'light.tint': '#D1EBEE',
      'light.overrides.primary-content': '#FFFFFF',
      'light.overrides.base-200': '',
      'light.overrides.primary': '#000000',
      'light.overrides.not-a-key': '#000000'
    });
    expect(result).toEqual({
      type: 'ok',
      input: { light: { ...lowercased(LIGHT), tint: '#d1ebee', overrides: { 'primary-content': '#ffffff' } } }
    });
  });
});

describe('themeFormValues', () => {
  test('without a stored theme, the form starts from the static colours with a derived dark scheme', () => {
    const values = themeFormValues(undefined);
    expect(values.darkMode).toBe('derived');
    const staticDark = staticSettings.colors.dark ?? staticSettings.colors.light;
    for (const key of THEME_INPUT_KEYS) {
      expect(values[themeFieldName('light', key)]).toBe(staticSettings.colors.light[key]);
      expect(values[themeFieldName('dark', key)]).toBe(staticDark[key]);
    }
  });

  test('a stored theme with a dark scheme and overrides fills every field from it', () => {
    const theme: ThemeInput = {
      light: { ...lowercased(LIGHT), tint: '#d1ebee', overrides: { 'base-200': '#eeeeee' } },
      dark: { ...lowercased(DARK), overrides: { 'primary-content': '#000000' } }
    } as ThemeInput;
    const values = themeFormValues(theme);
    expect(values.darkMode).toBe('custom');
    expect(values['light.primary']).toBe('#6b2d7a');
    expect(values['dark.warning']).toBe('#e16060');
    expect(values['light.tint']).toBe('#d1ebee');
    expect(values['dark.tint']).toBe('');
    expect(values['light.overrides.base-200']).toBe('#eeeeee');
    expect(values['dark.overrides.primary-content']).toBe('#000000');
    expect(values['light.overrides.primary-content']).toBe('');
    for (const key of DERIVED_KEYS) expect(values).toHaveProperty([overrideFieldName('dark', key)]);
  });

  test('the values of a stored theme map back to the same theme input', () => {
    const theme: ThemeInput = {
      light: { ...lowercased(LIGHT), tint: '#d1ebee', overrides: { 'base-200': '#eeeeee' } }
    } as ThemeInput;
    expect(themeInputFromFields(themeFormValues(theme))).toEqual({ type: 'ok', input: theme });
  });
});
