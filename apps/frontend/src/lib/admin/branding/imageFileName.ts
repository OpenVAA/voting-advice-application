/**
 * The names of the image files of a branding form: the names its file inputs post, the variants a removal posts and the files a refusal names.
 */

/** The variants of an image, one per scheme. */
export const IMAGE_VARIANTS = ['light', 'dark'] as const;

/** One of {@link IMAGE_VARIANTS}. */
export type ImageVariant = (typeof IMAGE_VARIANTS)[number];

/** The name of an image file: the image's own light or dark file, or that of a locale's replacement, e.g. `locale.fi.dark`. */
export type ImageFileName = ImageVariant | `locale.${string}.${ImageVariant}`;

/**
 * The name of a file of a locale's replacement image.
 * @param code - The locale.
 * @param variant - The light or the dark file.
 * @returns The name, e.g. `locale.fi.light`.
 */
export function localeFileName(code: string, variant: ImageVariant): ImageFileName {
  return `locale.${code}.${variant}`;
}

/**
 * The locale and the variant that a name of a locale's file gives.
 * @param name - Any name, e.g. a posted one.
 * @returns The locale and the variant, or `undefined` when the name is not one {@link localeFileName} makes. The locale may be one the project does not offer.
 */
export function parseLocaleFileName(name: string): { code: string; variant: ImageVariant } | undefined {
  const [, code, variant] = /^locale\.([^.]+)\.(light|dark)$/.exec(name) ?? [];
  return code ? { code, variant: variant as ImageVariant } : undefined;
}
