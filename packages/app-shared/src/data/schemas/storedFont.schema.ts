import { z } from 'zod';
import { FontNameSchema, HTTPS_ASSET_URL_PATTERN, isHttpsUrl, isSafeAssetUrl } from '../../settings/cssSafe.schema';
import { FONT_STYLES } from '../../settings/theme/fontFallback';

/**
 * The storage path of a branding font file, relative to the `public-assets` bucket: `<project uuid>/project/branding/<file uuid>.woff2`, lower-case hex only.
 *
 * The path is spliced into a CSS `url()` of the runtime theme `<style>`, so it must never be free-form: the pattern admits no quote, parenthesis, backslash, whitespace or `..` segment by construction.
 */
export const BRANDING_FONT_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/project\/branding\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.woff2$/;

/**
 * A branding font file path, see {@link BRANDING_FONT_PATH}.
 */
export const BrandingFontPathSchema = z
  .string()
  .regex(BRANDING_FONT_PATH, 'Expected a branding font path <project uuid>/project/branding/<file uuid>.woff2');

/**
 * The metrics of a font's regular face, in font units, read from the file when it is uploaded. They size the local fallback face so that text keeps its width and line height while the font loads.
 */
export const FontMetricsSchema = z.strictObject({
  /** The units per em (`head.unitsPerEm`). */
  unitsPerEm: z.number().int().positive(),
  /** The ascender (`hhea.ascender`). */
  ascent: z.number(),
  /** The descender (`hhea.descender`), usually negative. */
  descent: z.number(),
  /** The line gap (`hhea.lineGap`). */
  lineGap: z.number().nonnegative(),
  /** The frequency-weighted average advance width of the lowercase letters and the space. */
  xWidthAvg: z.number().positive()
});

/**
 * The weight range of a variable face, as CSS `font-weight: <min> <max>` takes it.
 */
const VariableWeightSchema = z
  .strictObject({
    min: z.number().int().min(1).max(1000),
    max: z.number().int().min(1).max(1000)
  })
  .refine(({ min, max }) => min <= max, 'Expected a variable weight range with min no greater than max');

/**
 * One uploaded woff2 face: a static 400 or 700, or a variable face over a weight range.
 */
const StoredFontFaceSchema = z.strictObject({
  /** The storage path of the woff2 file. */
  path: BrandingFontPathSchema,
  /** The weight: 400, 700 or a variable range. */
  weight: z.union([z.literal(400), z.literal(700), VariableWeightSchema]),
  /** Whether the face is italic. Normal when absent. */
  italic: z.boolean().optional()
});

/**
 * A font made of uploaded woff2 faces. Text needs a regular and a bold weight in normal style: either both 400 and 700 as static faces, or one variable face whose range covers 400-700. Italic faces are optional, and no two faces may serve the same weight in the same style.
 */
const UploadedFontSchema = z
  .strictObject({
    source: z.literal('upload'),
    /** The family name the faces are declared under. */
    family: FontNameSchema,
    /** Whether the font is a sans or a serif, which picks the local fallback and the fallback family list. */
    style: z.enum(FONT_STYLES),
    /** The uploaded faces. */
    faces: z.array(StoredFontFaceSchema).min(1),
    /** The metrics of the regular face. */
    metrics: FontMetricsSchema
  })
  .superRefine(({ faces }, context) => reportFaceRuleFailures(faces, context));

/**
 * A font loaded from a third-party `https:` stylesheet, which the project opts into explicitly.
 */
const StylesheetFontSchema = z.strictObject({
  source: z.literal('stylesheet'),
  /** The family name the stylesheet declares. */
  family: FontNameSchema,
  /** Whether the font is a sans or a serif, which picks the fallback family list. */
  style: z.enum(FONT_STYLES),
  /** The `https:` URL of the stylesheet. */
  stylesheetUrl: z
    .string()
    .refine(
      (url) => isSafeAssetUrl(url) && isHttpsUrl(url),
      'Expected an https: stylesheet URL free of whitespace, quotes, angle brackets, parentheses and backslashes'
    )
    .meta({ pattern: HTTPS_ASSET_URL_PATTERN })
});

/**
 * The stored shape of a project's branding font, the `font` member of the `app_settings.customization` JSONB column.
 *
 * ## Stored, not application
 *
 * This describes what the DATABASE holds: storage `path`s relative to the `public-assets` bucket and the metrics read from the regular face. The frontend resolves each path to a URL and computes the fallback face's overrides from the metrics.
 *
 * A font comes either from uploads or from a stylesheet, never both: the union is discriminated on `source` and both members are strict, so a value carrying `faces` and `stylesheetUrl` together is refused.
 *
 * ## Strict at every level
 *
 * Strictness is per-object and does not descend, including into array elements, so each face, its variable weight range and the metrics carry their own strict setting, and `storedFont.schema.test.ts` holds a rejection case for each.
 */
export const StoredFontSchema = z.discriminatedUnion('source', [UploadedFontSchema, StylesheetFontSchema]);

/**
 * The stored shape of a project's branding font.
 */
export type StoredFont = z.infer<typeof StoredFontSchema>;

/**
 * The metrics of a font's regular face, in font units.
 */
export type FontMetrics = z.infer<typeof FontMetricsSchema>;

/**
 * One uploaded face of a stored branding font.
 */
export type StoredFontFace = z.infer<typeof StoredFontFaceSchema>;

/**
 * Add an issue for each face that serves a weight and style another face already serves, and one at `faces` when the normal style lacks 400 or 700.
 * @param faces - The uploaded faces.
 * @param context - The refinement context.
 */
function reportFaceRuleFailures(faces: ReadonlyArray<StoredFontFace>, context: z.RefinementCtx): void {
  const ranges = faces.map(({ weight, italic }) => ({
    italic: italic ?? false,
    variable: typeof weight === 'object',
    min: typeof weight === 'object' ? weight.min : weight,
    max: typeof weight === 'object' ? weight.max : weight
  }));
  ranges.forEach((range, index) => {
    const overlapping = ranges
      .slice(0, index)
      .some((other) => other.italic === range.italic && other.min <= range.max && range.min <= other.max);
    if (overlapping)
      context.addIssue({
        code: 'custom',
        path: ['faces', index],
        message: 'Expected no two faces of the same weight and style'
      });
  });
  const normal = ranges.filter((range) => !range.italic);
  const variable = normal.filter((range) => range.variable);
  const hasStaticPair = [400, 700].every((weight) => normal.some((range) => !range.variable && range.min === weight));
  const hasVariable = variable.length === 1 && variable[0].min <= 400 && variable[0].max >= 700;
  if (!hasStaticPair && !hasVariable)
    context.addIssue({
      code: 'custom',
      path: ['faces'],
      message:
        'Expected normal-style faces of weights 400 and 700, or one variable face covering 400-700; italics are optional'
    });
}
