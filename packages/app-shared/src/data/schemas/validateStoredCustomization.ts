import { StoredCustomizationSchema } from './storedCustomization.schema';
import { reportThemeContrastFailures } from '../../settings/theme/reportThemeContrastFailures';
import { ThemeInputSchema } from '../../settings/theme/themeInput.schema';
import { formatIssuePath } from '../../utils/formatIssuePath';
import type { StoredCustomization } from './storedCustomization.schema';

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
    super(`Refused customization: ${issues.map(({ path, message }) => `${path}: ${message}`).join('; ')}`);
    this.name = 'CustomizationValidationError';
    this.issues = issues;
  }
}

/**
 * Validate a customization before it is written to `app_settings.customization`: the strict stored shape, the font rules and the theme's contrast, each failure named by its path. A palette that fails contrast is named by its scheme, the failing pair and the ratio.
 *
 * The dev-seed writer and the Admin App's branding editor use it. The database holds every other write to the shape alone (`312-app-settings-shape.sql`), and the read side drops a member that fails a rule only this function knows.
 * @param value - The customization to write.
 * @returns The parsed customization.
 * @throws {CustomizationValidationError} When any part of the value is refused.
 */
export function validateStoredCustomization(value: unknown): StoredCustomization {
  const result = StoredCustomizationWriteSchema.safeParse(value);
  if (result.success) return result.data;
  throw new CustomizationValidationError(
    result.error.issues.map((issue) => ({
      path: formatIssuePath(issue),
      message: issue.message
    }))
  );
}
