import { formatContrastFailure } from './contrastPairs';
import { deriveTheme, ThemeContrastError } from './deriveTheme';
import { ThemeInputSchema } from './themeInput.schema';
import { StoredCustomizationSchema } from '../../data/schemas/storedCustomization.schema';
import type { z } from 'zod';
import type { StoredCustomization } from '../../data/schemas/storedCustomization.schema';
import type { ThemeInput } from './themeKeys';

/**
 * Add one issue per contrast failure of the theme `colors` derive, at the path of the failing scheme. Colours that fail the shape or hex checks are left to those checks' own issues.
 * @param colors - The colour inputs.
 * @param context - The refinement context.
 */
export function reportThemeContrastFailures(colors: ThemeInput, context: z.RefinementCtx): void {
  if (!ThemeInputSchema.safeParse(colors).success) return;
  try {
    deriveTheme(colors);
  } catch (error) {
    if (!(error instanceof ThemeContrastError)) throw error;
    for (const failure of error.failures)
      context.addIssue({
        code: 'custom',
        path: [failure.scheme === 'light' ? 'light' : 'dark'],
        message: formatContrastFailure(failure)
      });
  }
}

/**
 * The write schema of the `app_settings.customization` JSONB column: {@link StoredCustomizationSchema} with the contrast check added to `theme`.
 *
 * The read schema checks the theme's shape only, so a stored theme that fails contrast still parses and the read side can drop it alone after `deriveTheme` refuses it. A write is refused up front instead.
 */
export const StoredCustomizationWriteSchema = StoredCustomizationSchema.extend({
  theme: ThemeInputSchema.superRefine(reportThemeContrastFailures).optional()
});

/**
 * One refused path of a customization and the reason, the path joined with `.`.
 */
export type CustomizationValidationIssue = {
  path: string;
  message: string;
};

/**
 * The error {@link validateStoredCustomization} throws. Its message names every refused path; `issues` lists them for callers that show them one by one.
 */
export class CustomizationValidationError extends Error {
  readonly issues: ReadonlyArray<CustomizationValidationIssue>;

  constructor(issues: ReadonlyArray<CustomizationValidationIssue>) {
    super(`Refused branding: ${issues.map(({ path, message }) => `${path}: ${message}`).join('; ')}`);
    this.name = 'CustomizationValidationError';
    this.issues = issues;
  }
}

/**
 * Validate a customization before it is written to `app_settings.customization`: the strict stored shape, the font rules and the theme's contrast, each failure named by its path. A palette that fails contrast is named by its scheme, the failing pair and the ratio.
 *
 * This is the one write-side validator: the dev-seed writer uses it, and so will the Admin App's branding editor. The `bulk_import` RPC and direct PostgREST writes bypass it, which the read side covers by dropping a failing member alone. No app-side caller of the bulk import writes `customization` today, so the bypass is reachable only through direct database or API writes.
 * @param value - The customization to write.
 * @returns The parsed customization.
 * @throws {CustomizationValidationError} When any part of the value is refused.
 */
export function validateStoredCustomization(value: unknown): StoredCustomization {
  const result = StoredCustomizationWriteSchema.safeParse(value);
  if (result.success) return result.data;
  throw new CustomizationValidationError(
    result.error.issues.map((issue) => ({
      path: issue.path.length > 0 ? issue.path.map(String).join('.') : '(root)',
      message: issue.message
    }))
  );
}
