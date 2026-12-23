/**
 * Branding asset refs of a template and their resolution to stored paths.
 *
 * A template names its branding files by their names in {@link BRANDING_ASSETS_DIR}, not by storage paths: the paths exist only once the writer has uploaded the files. {@link resolveBrandingAssets} reads each named file, hands its bytes to a `place` callback that returns the file's storage path, and builds the customization as it is stored, with the font metrics read from the regular face.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWoff2Metrics } from '@openvaa/app-shared/fonts';
import type { FontMetrics, StoredCustomization, StoredFont } from '@openvaa/app-shared';
import type { BrandingAssetExtension } from './supabaseAdminClient';

/**
 * Absolute path to the committed branding assets directory, resolved from `import.meta.url` so it is stable whichever workspace runs the seed.
 */
export const BRANDING_ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'assets', 'branding');

/**
 * An image a template names by its file in {@link BRANDING_ASSETS_DIR}, with an optional dark-scheme variant.
 */
export type TemplateImageRef = {
  asset: string;
  assetDark?: string;
  alt?: string;
};

/**
 * A poster a template names by its file in {@link BRANDING_ASSETS_DIR}. Its `alt` is a locale object, as a stored poster's is, and the writer stores it unchanged.
 */
export type TemplatePosterRef = Omit<TemplateImageRef, 'alt'> & {
  alt?: Record<string, string>;
};

/**
 * A partner logo a template names by its files in {@link BRANDING_ASSETS_DIR}: a light image, an optional dark one and optional replacements per locale. `id`, `alt` and `href` are stored unchanged.
 */
export type TemplatePartnerLogoRef = {
  id: string;
  asset: string;
  assetDark?: string;
  byLocale?: Record<string, { asset: string; assetDark?: string }>;
  alt?: Record<string, string>;
  href?: string;
};

/**
 * One woff2 face a template names by its file in {@link BRANDING_ASSETS_DIR}.
 */
export type TemplateFontFaceRef = {
  asset: string;
  weight: 400 | 700 | { min: number; max: number };
  italic?: boolean;
};

/**
 * An uploaded font as a template declares it: its faces named by file, and no metrics, which are read from the regular face.
 */
export type TemplateUploadFont = {
  source: 'upload';
  family: string;
  style: 'sans' | 'serif';
  faces: Array<TemplateFontFaceRef>;
};

/**
 * The `customization` of a template's `app_settings` row: the stored customization with its images and uploaded font faces named by asset file instead of by storage path.
 */
export type TemplateCustomization = Omit<
  StoredCustomization,
  'publisherLogo' | 'poster' | 'contestantPoster' | 'adminPoster' | 'shareImage' | 'partnerLogos' | 'favicon' | 'font'
> & {
  publisherLogo?: TemplateImageRef | null;
  poster?: TemplatePosterRef | null;
  contestantPoster?: TemplatePosterRef | null;
  adminPoster?: TemplatePosterRef | null;
  shareImage?: TemplatePosterRef | null;
  partnerLogos?: Array<TemplatePartnerLogoRef>;
  favicon?: TemplateImageRef | null;
  font?: TemplateUploadFont | Extract<StoredFont, { source: 'stylesheet' }>;
};

/**
 * Stores one asset file and returns its storage path.
 * @param bytes - The file's bytes.
 * @param ext - The file's extension.
 * @param asset - The file's name in {@link BRANDING_ASSETS_DIR}, for error messages.
 */
export type PlaceBrandingAsset = (bytes: Uint8Array, ext: BrandingAssetExtension, asset: string) => Promise<string>;

/** The image members of a customization. */
const IMAGE_MEMBERS = ['publisherLogo', 'poster', 'contestantPoster', 'adminPoster', 'shareImage', 'favicon'] as const;

/** The extensions a branding asset may have. */
const ASSET_EXTENSIONS: ReadonlyArray<BrandingAssetExtension> = ['woff2', 'svg', 'png'];

/**
 * Resolve the asset refs of a template's customization to storage paths.
 *
 * Each distinct file is read once and placed once, in order, with sequential awaits. The partner logos are resolved after the image members, keeping their order, `id`, `alt` and `href`, with each `byLocale` replacement resolved like the default image. The font's `metrics` are read from its regular face (weight 400, normal style), or from its single variable normal face, and carry exactly the members the stored metrics schema allows. The result is not validated; the caller validates it.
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

  const stored: Record<string, unknown> = { ...customization };

  for (const member of IMAGE_MEMBERS) {
    const ref = customization[member];
    if (ref == null) continue;
    const { asset, assetDark, ...rest } = ref;
    const image: Record<string, unknown> = { path: (await resolve(asset)).path };
    if (assetDark !== undefined) image.pathDark = (await resolve(assetDark)).path;
    stored[member] = { ...image, ...rest };
  }

  if (customization.partnerLogos) {
    const logos: Array<Record<string, unknown>> = [];
    for (const { asset, assetDark, byLocale, ...rest } of customization.partnerLogos) {
      const logo: Record<string, unknown> = { id: rest.id, path: (await resolve(asset)).path };
      if (assetDark !== undefined) logo.pathDark = (await resolve(assetDark)).path;
      if (byLocale) {
        const replacements: Record<string, { path: string; pathDark?: string }> = {};
        for (const [locale, image] of Object.entries(byLocale)) {
          replacements[locale] = { path: (await resolve(image.asset)).path };
          if (image.assetDark !== undefined) replacements[locale].pathDark = (await resolve(image.assetDark)).path;
        }
        logo.byLocale = replacements;
      }
      logos.push({ ...logo, ...rest });
    }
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
 * The extension of an asset name, refusing a name that could leave {@link BRANDING_ASSETS_DIR} or that has no supported extension.
 * @param asset - The asset's file name.
 * @returns The extension.
 */
function assetExtension(asset: string): BrandingAssetExtension {
  if (asset.length === 0 || asset.includes('/') || asset.includes('\\') || asset.includes('..'))
    throw new Error(`Branding asset '${asset}' must be a plain file name in ${BRANDING_ASSETS_DIR}`);
  const ext = asset.slice(asset.lastIndexOf('.') + 1) as BrandingAssetExtension;
  if (!asset.includes('.') || !ASSET_EXTENSIONS.includes(ext))
    throw new Error(`Branding asset '${asset}' has an unsupported extension (expected ${ASSET_EXTENSIONS.join(', ')})`);
  return ext;
}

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
