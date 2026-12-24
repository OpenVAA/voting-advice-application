import { formatContrastFailure } from './contrastPairs';
import { evaluateTheme } from './deriveTheme';
import { ThemeInputSchema } from './themeInput.schema';
import type { z } from 'zod';
import type { ThemeInput } from './themeInput.schema';

/**
 * Add one issue per contrast failure of the theme `colors` derive, at the path of the failing scheme. Colours that fail the shape or hex checks are left to those checks' own issues.
 * @param colors - The colour inputs.
 * @param context - The refinement context.
 */
export function reportThemeContrastFailures(colors: ThemeInput, context: z.RefinementCtx): void {
  if (!ThemeInputSchema.safeParse(colors).success) return;
  for (const failure of evaluateTheme(colors).failures)
    context.addIssue({
      code: 'custom',
      path: [failure.scheme === 'light' ? 'light' : 'dark'],
      message: formatContrastFailure(failure)
    });
}
