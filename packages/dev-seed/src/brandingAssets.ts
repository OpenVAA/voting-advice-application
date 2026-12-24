/**
 * Branding asset refs of a template and their resolution to stored paths.
 *
 * A template names its branding files by their names in {@link BRANDING_ASSETS_DIR}, not by storage paths: the paths exist only once the writer has uploaded the files. {@link resolveBrandingAssets} reads each named file, hands its bytes to a `place` callback that returns the file's storage path, and builds the customization as it is stored, with the font metrics read from the regular face.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWoff2Metrics } from '@openvaa/app-shared/fonts';
import type {
  ContentPage,
  FontMetrics,
  StoredCustomization,
  StoredFont,
  StoredFontFace,
  StoredLocaleImage,
  StoredLocalizedImage,
  StoredPageHero,
  StoredPartnerLogo,
  StoredPoster
} from '@openvaa/app-shared';

/**
 * Resolve the asset refs of a template's customization to storage paths.
 *
 * Each distinct file is read once and placed once, in order, with sequential awaits. The partner logos are resolved after the image members, keeping their order, `id`, `alt` and `href`. The `byLocale` replacements of every image are resolved like its default image. The font's `metrics` are read from its regular face (weight 400, normal style), or from its single variable normal face, and carry exactly the members the stored metrics schema allows. The result is not validated; the caller validates it.
 *
 * @param customization - The template's customization.
 * @param place - Stores one file and returns its storage path.
 * @returns The customization in its stored shape.
 * @throws Error naming the asset when its name is unsafe or has an unsupported extension, the file cannot be read, its metrics cannot be read or `place` fails.
 */
export async function resolveBrandingAssets(
  customization: TemplateCustomization,
  place: PlaceBrandingAsset
): Promise<Record<string, unknown>> {
  const placed = new Map<string, { path: string; bytes: Uint8Array }>();

  async function resolve(asset: string): Promise<{ path: string; bytes: Uint8Array }> {
    const known = placed.get(asset);
    if (known) return known;
    const ext = assetExtension(asset);
    const bytes = readAsset(asset);
    let path: string;
    try {
      path = await place(bytes, ext, asset);
    } catch (error) {
      throw new Error(`Storing branding asset '${asset}' failed: ${(error as Error).message}`, { cause: error });
    }
    const entry = { path, bytes };
    placed.set(asset, entry);
    return entry;
  }

  async function resolveImage({
    asset,
    assetDark,
    byLocale,
    ...rest
  }: LocalizedAssetRef<StoredLocaleImage>): Promise<Record<string, unknown>> {
    const { path } = await resolve(asset);
    const pathDark = assetDark !== undefined ? (await resolve(assetDark)).path : undefined;
    const image: Record<string, unknown> = { path, ...(pathDark !== undefined ? { pathDark } : {}), ...rest };
    if (byLocale) {
      const replacements: Record<string, Record<string, unknown>> = {};
      for (const [locale, replacement] of Object.entries(byLocale))
        replacements[locale] = await resolveImage(replacement);
      image.byLocale = replacements;
    }
    return image;
  }

  const stored: Record<string, unknown> = { ...customization };

  for (const member of IMAGE_MEMBERS) {
    const ref = customization[member];
    if (ref != null) stored[member] = await resolveImage(ref);
  }

  if (customization.partnerLogos) {
    const logos: Array<Record<string, unknown>> = [];
    for (const logo of customization.partnerLogos) logos.push(await resolveImage(logo));
    stored.partnerLogos = logos;
  }

  const font = customization.font;
  if (font?.source === 'upload') {
    const faces: Array<Record<string, unknown>> = [];
    let metrics: FontMetrics | undefined;
    const regular = font.faces.find((face) => face.weight === 400 && !face.italic);
    const variable = font.faces.filter((face) => typeof face.weight === 'object' && !face.italic);
    const metricsFace = regular ?? (variable.length === 1 ? variable[0] : undefined);
    for (const face of font.faces) {
      const { asset, ...rest } = face;
      const { path, bytes } = await resolve(asset);
      faces.push({ path, ...rest });
      if (face === metricsFace) {
        const { unitsPerEm, ascent, descent, lineGap, xWidthAvg } = readWoff2Metrics(bytes, asset);
        metrics = { unitsPerEm, ascent, descent, lineGap, xWidthAvg };
      }
    }
    stored.font = { ...font, faces, ...(metrics ? { metrics } : {}) };
  }

  return stored;
}

/**
 * The `customization` of a template's `app_settings` row: the stored customization with its images and uploaded font faces named by asset file instead of by storage path.
 *
 * A template sets no hero image in `pages`, because {@link resolveBrandingAssets} does not upload one.
 */
export type TemplateCustomization = Omit<
  StoredCustomization,
  | 'publisherLogo'
  | 'poster'
  | 'contestantPoster'
  | 'adminPoster'
  | 'shareImage'
  | 'partnerLogos'
  | 'favicon'
  | 'font'
  | 'pages'
> & {
  publisherLogo?: LocalizedAssetRef<StoredLocalizedImage> | null;
  poster?: TemplatePosterRef | null;
  contestantPoster?: TemplatePosterRef | null;
  adminPoster?: TemplatePosterRef | null;
  shareImage?: TemplatePosterRef | null;
  partnerLogos?: Array<TemplatePartnerLogoRef>;
  favicon?: TemplateImageRef | null;
  font?: TemplateUploadFont | Extract<StoredFont, { source: 'stylesheet' }>;
  pages?: Partial<Record<ContentPage, { hero?: Exclude<StoredPageHero, { type: 'image' }> }>>;
};

/**
 * A stored image as a template declares it: its files named by their names in {@link BRANDING_ASSETS_DIR} instead of by storage path, and no replacements per locale, which {@link LocalizedAssetRef} adds. The other members are stored unchanged.
 */
type AssetRef<TStored extends { path: string; pathDark?: string }> = Omit<TStored, 'path' | 'pathDark' | 'byLocale'> & {
  asset: string;
  assetDark?: string;
};

/**
 * A stored image with a replacement per locale as a template declares it: the replacements name their files as the default image does.
 */
type LocalizedAssetRef<TStored extends { path: string; pathDark?: string }> = AssetRef<TStored> & {
  byLocale?: Record<string, AssetRef<StoredLocaleImage>>;
};

/**
 * An image a template names by its file, with an optional dark-scheme variant, no alt text and no replacements per locale.
 */
export type TemplateImageRef = AssetRef<StoredLocaleImage>;

/**
 * A poster a template names by its files, with optional replacements per locale. Its `alt` is a locale object, as a stored poster's is.
 */
export type TemplatePosterRef = LocalizedAssetRef<StoredPoster>;

/**
 * A partner logo a template names by its files: a light image, an optional dark one and optional replacements per locale.
 */
export type TemplatePartnerLogoRef = LocalizedAssetRef<StoredPartnerLogo>;

/**
 * An uploaded font as a template declares it: its faces named by file, and no metrics, which are read from the regular face.
 */
export type TemplateUploadFont = Omit<Extract<StoredFont, { source: 'upload' }>, 'faces' | 'metrics'> & {
  faces: Array<TemplateFontFaceRef>;
};

/**
 * One woff2 face a template names by its file in {@link BRANDING_ASSETS_DIR}.
 */
export type TemplateFontFaceRef = Omit<StoredFontFace, 'path'> & { asset: string };

/**
 * Stores one asset file and returns its storage path.
 * @param bytes - The file's bytes.
 * @param ext - The file's extension.
 * @param asset - The file's name in {@link BRANDING_ASSETS_DIR}, for error messages.
 */
export type PlaceBrandingAsset = (bytes: Uint8Array, ext: BrandingAssetExtension, asset: string) => Promise<string>;

/**
 * A `place` callback that stores nothing and returns a placeholder branding path, distinct per call, of the shape `validateStoredCustomization` accepts. It lets a customization be validated before its assets are uploaded, when the real paths do not exist yet.
 * @returns The callback.
 */
export function placeholderBrandingPath(): PlaceBrandingAsset {
  let index = 0;
  return async (_bytes, ext) =>
    `00000000-0000-4000-8000-000000000000/project/branding/00000000-0000-4000-8000-${(index++).toString(16).padStart(12, '0')}.${ext}`;
}

/**
 * The extension of an asset name, refusing a name that could leave {@link BRANDING_ASSETS_DIR} or that has no supported extension.
 * @param asset - The asset's file name.
 * @returns The extension.
 */
function assetExtension(asset: string): BrandingAssetExtension {
  if (asset.length === 0 || asset.includes('/') || asset.includes('\\') || asset.includes('..'))
    throw new Error(`Branding asset '${asset}' must be a plain file name in ${BRANDING_ASSETS_DIR}`);
  const ext = asset.slice(asset.lastIndexOf('.') + 1);
  if (!asset.includes('.') || !Object.hasOwn(BRANDING_CONTENT_TYPES, ext))
    throw new Error(
      `Branding asset '${asset}' has an unsupported extension (expected ${Object.keys(BRANDING_CONTENT_TYPES).join(', ')})`
    );
  return ext as BrandingAssetExtension;
}

/** The content type each branding asset extension is stored with. */
export const BRANDING_CONTENT_TYPES = {
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  png: 'image/png'
} as const;

/**
 * The extensions a branding asset may have.
 */
export type BrandingAssetExtension = keyof typeof BRANDING_CONTENT_TYPES;

/**
 * Read one asset file.
 * @param asset - The asset's file name.
 * @returns The file's bytes.
 */
function readAsset(asset: string): Uint8Array {
  try {
    return new Uint8Array(readFileSync(join(BRANDING_ASSETS_DIR, asset)));
  } catch (error) {
    throw new Error(
      `Branding asset '${asset}' cannot be read from ${BRANDING_ASSETS_DIR}: ${(error as Error).message}`,
      {
        cause: error
      }
    );
  }
}

/**
 * Absolute path to the committed branding assets directory, resolved from `import.meta.url` so it is stable whichever workspace runs the seed.
 */
export const BRANDING_ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'assets', 'branding');

/** The image members of a customization. */
const IMAGE_MEMBERS = ['publisherLogo', 'poster', 'contestantPoster', 'adminPoster', 'shareImage', 'favicon'] as const;
