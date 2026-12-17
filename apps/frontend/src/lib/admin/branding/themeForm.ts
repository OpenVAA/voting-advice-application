/**
 * The colour form of the Admin App's branding editor, mapped to and from a {@link ThemeInput}.
 *
 * The browser builds the input it previews from the form's field state, and the form action builds the input it validates from the posted fields, both through {@link themeInputFromFields}, so the two cannot disagree on what a form means.
 */

import { DERIVED_KEYS, HexColorSchema, staticSettings, THEME_INPUT_KEYS } from '@openvaa/app-shared';
import type { DerivedKey, ThemeColorInput, ThemeInput, ThemeInputKey, ThemeScheme } from '@openvaa/app-shared';

/**
 * Why a colour field is refused: a required brand colour left empty, or a value that is not a six-digit hex colour.
 */
export type ThemeFieldError = 'required' | 'invalidColor';

/**
 * Whether the dark scheme is derived from the light colours or given in the form.
 */
export type DarkMode = 'derived' | 'custom';

/**
 * The colour form's values: every field by its name, see {@link themeFieldName} and {@link overrideFieldName}, plus the dark scheme's mode.
 */
export type ThemeFormValues = Record<string, string> & {
  darkMode: DarkMode;
};

/**
 * The outcome of {@link themeInputFromFields}: the theme input, or the refused fields by name.
 */
export type ThemeFormResult =
  { type: 'ok'; input: ThemeInput } | { type: 'invalid'; fields: Record<string, ThemeFieldError> };

/**
 * The name of a brand colour or tint field, e.g. `light.base-100`.
 * @param scheme - The colour scheme.
 * @param key - The brand colour key or `tint`.
 * @returns The field name.
 */
export function themeFieldName(scheme: ThemeScheme, key: ThemeInputKey | 'tint'): string {
  return `${scheme}.${key}`;
}

/**
 * The name of an override field, e.g. `dark.overrides.primary-content`.
 * @param scheme - The colour scheme.
 * @param key - The derived colour key.
 * @returns The field name.
 */
export function overrideFieldName(scheme: ThemeScheme, key: DerivedKey): string {
  return `${scheme}.overrides.${key}`;
}

/**
 * Build the theme input a colour form describes. The six brand colours of each included scheme are required; the tint and the overrides are optional, and an empty field leaves them out. The dark scheme is included only when `darkMode` is `custom`, so a derived dark scheme posts no `dark` member. Colours are lowercased.
 *
 * Only the fields this form defines are read, so an unknown field, such as an override of a key that is not derived, is ignored.
 * @param fields - The form's fields by name, e.g. the string entries of a posted `FormData`.
 * @returns The theme input, or every refused field with its reason.
 */
export function themeInputFromFields(fields: Readonly<Record<string, string>>): ThemeFormResult {
  const errors: Record<string, ThemeFieldError> = {};

  function read(name: string, required: boolean): string | undefined {
    const value = (fields[name] ?? '').trim();
    if (value === '') {
      if (required) errors[name] = 'required';
      return undefined;
    }
    if (!HexColorSchema.safeParse(value).success) {
      errors[name] = 'invalidColor';
      return undefined;
    }
    return value.toLowerCase();
  }

  function readScheme(scheme: ThemeScheme): ThemeColorInput {
    const colours: Record<string, string | undefined> = {};
    for (const key of THEME_INPUT_KEYS) colours[key] = read(themeFieldName(scheme, key), true);
    const tint = read(themeFieldName(scheme, 'tint'), false);
    const overrides: Partial<Record<DerivedKey, string>> = {};
    for (const key of DERIVED_KEYS) {
      const value = read(overrideFieldName(scheme, key), false);
      if (value) overrides[key] = value;
    }
    return {
      ...(colours as Record<ThemeInputKey, string>),
      ...(tint ? { tint } : {}),
      ...(Object.keys(overrides).length > 0 ? { overrides } : {})
    };
  }

  const light = readScheme('light');
  const dark = fields.darkMode === 'custom' ? readScheme('dark') : undefined;
  if (Object.keys(errors).length > 0) return { type: 'invalid', fields: errors };
  return { type: 'ok', input: dark ? { light, dark } : { light } };
}

/**
 * The colour form's initial values: the stored theme's, or, when the project has none, the default colours of `staticSettings.colors`, so the form starts from what voters see now. The dark fields are prefilled even while the dark scheme is derived, so switching to a custom dark scheme starts from sensible colours.
 * @param theme - The stored theme input, if any.
 * @returns Every field's value, `''` for an empty optional field, and `darkMode` `custom` exactly when the theme has a dark scheme.
 */
export function themeFormValues(theme: ThemeInput | undefined): ThemeFormValues {
  const source = theme ?? staticSettings.colors;
  const schemes: Record<ThemeScheme, ThemeColorInput> = {
    light: source.light,
    dark: source.dark ?? staticSettings.colors.dark ?? staticSettings.colors.light
  };
  const values: Record<string, string> = {};
  for (const scheme of ['light', 'dark'] as const) {
    const colours = schemes[scheme];
    for (const key of THEME_INPUT_KEYS) values[themeFieldName(scheme, key)] = colours[key];
    values[themeFieldName(scheme, 'tint')] = colours.tint ?? '';
    for (const key of DERIVED_KEYS) values[overrideFieldName(scheme, key)] = colours.overrides?.[key] ?? '';
  }
  return { ...values, darkMode: theme?.dark ? 'custom' : 'derived' };
}
