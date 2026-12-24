/**
 * The rules for files uploaded through the Admin App's branding editor: which types each slot accepts and how large, how a file's type is told, how a font upload becomes stored faces, and where the files are stored.
 *
 * A file's type is decided by its bytes alone. Its name and the type the browser claims are never read.
 */

import { isPlainObject } from '@openvaa/app-shared';
import { readWoff2Metrics, WOFF2_MAX_BYTES } from '@openvaa/app-shared/fonts';
import { FONT_SLOTS, IMAGE_SLOTS, isPageHeroSlot } from '#lib/admin/branding/brandingGroups.ts';
import { isSvgDocument, sanitizeSvg } from './sanitizeSvg';
import type { FontMetrics, StoredCustomization, StoredFontFace } from '@openvaa/app-shared';
import type { FontSlot, ImageSlot, PageHeroSlot } from '#lib/admin/branding/brandingGroups.ts';

const KIB = 1024;
const MIB = 1024 * KIB;

/** The largest poster file, in bytes. */
const POSTER_MAX_BYTES = 5 * MIB;

/**
 * A file type the branding editor can tell from a file's bytes, or `unknown`.
 */
export type BrandingFileType = 'png' | 'jpeg' | 'webp' | 'svg' | 'woff2' | 'unknown';

/**
 * The extension a branding file is stored under.
 */
export type BrandingExtension = 'png' | 'jpg' | 'webp' | 'svg' | 'woff2';

/**
 * The content type each stored extension is served with.
 */
export const BRANDING_CONTENT_TYPES: Readonly<Record<BrandingExtension, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2'
};

/** The stored extension of each known file type. */
const EXTENSIONS: Readonly<Record<Exclude<BrandingFileType, 'unknown'>, BrandingExtension>> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
  svg: 'svg',
  woff2: 'woff2'
};

/**
 * The image types an image rule accepts and the largest file of each, in bytes.
 */
export type ImageRule = Readonly<Partial<Record<Exclude<BrandingFileType, 'woff2' | 'unknown'>, number>>>;

/**
 * The image types each image slot accepts and the largest file of each, in bytes. Among the image slots, SVG is accepted for the logo and the favicon only, and the share image takes PNG and JPEG only, the formats link previews show.
 */
export const IMAGE_SLOT_RULES: Readonly<Record<ImageSlot, ImageRule>> = {
  publisherLogo: { png: 2 * MIB, jpeg: 2 * MIB, webp: 2 * MIB, svg: 256 * KIB },
  favicon: { png: 512 * KIB, jpeg: 512 * KIB, webp: 512 * KIB, svg: 64 * KIB },
  poster: { png: POSTER_MAX_BYTES, jpeg: POSTER_MAX_BYTES, webp: POSTER_MAX_BYTES },
  contestantPoster: { png: POSTER_MAX_BYTES, jpeg: POSTER_MAX_BYTES, webp: POSTER_MAX_BYTES },
  adminPoster: { png: POSTER_MAX_BYTES, jpeg: POSTER_MAX_BYTES, webp: POSTER_MAX_BYTES },
  shareImage: { png: 2 * MIB, jpeg: 2 * MIB }
};

/**
 * The image types a content page's hero image accepts and the largest file of each, in bytes: the posters' rule. Every file of a hero, its light and dark images, takes it.
 */
export const PAGE_HERO_RULE: ImageRule = { png: POSTER_MAX_BYTES, jpeg: POSTER_MAX_BYTES, webp: POSTER_MAX_BYTES };

/**
 * The image types a partner logo file accepts and the largest file of each, in bytes. Every file of an entry, its light, dark and per-locale images, takes the same rule.
 */
export const PARTNER_LOGO_RULES: ImageRule = { png: 512 * KIB, jpeg: 512 * KIB, webp: 512 * KIB, svg: 128 * KIB };

/**
 * The largest request body a partner logo form posts, in bytes: sixteen files at the raster limit (a light and a dark image, and both for each of seven locales), plus 256 KiB for the other fields and the multipart framing. It stays within {@link BRANDING_FORM_MAX_BYTES}, so the production server's `BODY_SIZE_LIMIT` admits it.
 */
export const PARTNER_LOGO_FORM_MAX_BYTES = 16 * 512 * KIB + 256 * KIB;

/**
 * The largest request body a branding form posts, in bytes: the larger of the font form with four faces and an image slot with a light and a dark poster, plus 256 KiB for the other fields and the multipart framing. The production server's `BODY_SIZE_LIMIT` must be at least this. An image slot saved with many large locale replacements at once can be larger; the server then refuses it with 413 and the page asks for fewer files at a time.
 */
export const BRANDING_FORM_MAX_BYTES = Math.max(4 * WOFF2_MAX_BYTES, 2 * POSTER_MAX_BYTES) + 256 * KIB;

/**
 * An uploaded file: its name, for messages only, and its bytes.
 */
export type UploadedFile = {
  name: string;
  bytes: Uint8Array;
};

/**
 * Why an uploaded file is refused.
 */
export type UploadRefusal = 'fileType' | 'fileSize' | 'svgUnsafe';

/**
 * The result of {@link checkImageUpload}: the bytes to store with their extension and content type, or a refusal.
 */
export type ImageUploadResult =
  | { type: 'ok'; ext: BrandingExtension; contentType: string; bytes: Uint8Array }
  | { type: 'refused'; reason: UploadRefusal };

/**
 * Check an image uploaded for a slot, a page hero or a partner logo: its type by its bytes, then that type's size limit. An SVG is sanitised, and the sanitised SVG is what is returned to store.
 * @param slot - The image slot, a page hero slot, or `partnerLogo` for any file of a partner logo.
 * @param file - The uploaded file.
 * @returns The bytes to store with their extension and content type, or why the file is refused.
 */
export function checkImageUpload(
  slot: ImageSlot | PageHeroSlot | 'partnerLogo',
  file: UploadedFile
): ImageUploadResult {
  const rules =
    slot === 'partnerLogo' ? PARTNER_LOGO_RULES : isPageHeroSlot(slot) ? PAGE_HERO_RULE : IMAGE_SLOT_RULES[slot];
  if (file.bytes.length > Math.max(...Object.values(rules))) return { type: 'refused', reason: 'fileSize' };
  const fileType = detectFileType(file.bytes);
  if (fileType === 'unknown' || fileType === 'woff2') return { type: 'refused', reason: 'fileType' };
  const limit = rules[fileType];
  if (limit === undefined) return { type: 'refused', reason: 'fileType' };
  if (file.bytes.length > limit) return { type: 'refused', reason: 'fileSize' };
  let bytes = file.bytes;
  if (fileType === 'svg') {
    const sanitised = sanitizeSvg(decodeText(file.bytes) ?? '');
    if (sanitised.type !== 'ok') return { type: 'refused', reason: 'svgUnsafe' };
    bytes = new TextEncoder().encode(sanitised.svg);
  }
  const ext = EXTENSIONS[fileType];
  return { type: 'ok', ext, contentType: BRANDING_CONTENT_TYPES[ext], bytes };
}

/**
 * Tell a file's type from its bytes: PNG, JPEG, WebP and WOFF2 by their signatures, SVG by parsing as an XML document with an `<svg>` root.
 * @param bytes - The file's bytes.
 * @returns The type, or `unknown`.
 */
export function detectFileType(bytes: Uint8Array): BrandingFileType {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes.subarray(8), ascii('WEBP'))) return 'webp';
  if (startsWith(bytes, ascii('wOF2'))) return 'woff2';
  const text = decodeText(bytes);
  if (text !== undefined && text.trimStart().startsWith('<') && isSvgDocument(text)) return 'svg';
  return 'unknown';
}

/**
 * One face of a font upload, described before it is stored: its slot, its weight and style as stored, and its bytes.
 */
export type DescribedFontFace = Omit<StoredFontFace, 'path' | 'italic'> & {
  slot: FontSlot;
  italic: boolean;
  bytes: Uint8Array;
};

/**
 * The result of {@link describeFontUpload}: the faces and the regular face's metrics, or a refusal naming the file when one is at fault.
 */
export type FontUploadResult =
  | { type: 'ok'; faces: Array<DescribedFontFace>; metrics: FontMetrics }
  | { type: 'refused'; reason: 'fontFile' | 'fileSize'; file: FontSlot }
  | { type: 'refused'; reason: 'fontWeights' };

/**
 * Describe the files of a font upload as stored faces, before any is stored. Each file must carry the WOFF2 signature and fit {@link WOFF2_MAX_BYTES}, both checked before its metrics are read. A variable file takes the weight range of its `wght` axis; a static one takes 400 in the regular and italic slots and 700 in the bold ones. The metrics are the regular face's.
 *
 * Whether the faces together cover 400 and 700 and whether two of them overlap is left to `validateStoredCustomization`, which the caller runs on the whole customization before storing anything.
 * @param files - The uploaded files by slot.
 * @returns The faces in slot order and the metrics, or why the upload is refused.
 */
export function describeFontUpload(files: Readonly<Partial<Record<FontSlot, UploadedFile>>>): FontUploadResult {
  if (!files.regular) return { type: 'refused', reason: 'fontWeights' };
  const faces: Array<DescribedFontFace & { metrics: FontMetrics }> = [];
  for (const slot of FONT_SLOTS) {
    const file = files[slot];
    if (!file) continue;
    if (detectFileType(file.bytes) !== 'woff2') return { type: 'refused', reason: 'fontFile', file: slot };
    if (file.bytes.length > WOFF2_MAX_BYTES) return { type: 'refused', reason: 'fileSize', file: slot };
    let read: ReturnType<typeof readWoff2Metrics>;
    try {
      read = readWoff2Metrics(file.bytes, file.name);
    } catch {
      return { type: 'refused', reason: 'fontFile', file: slot };
    }
    const { unitsPerEm, ascent, descent, lineGap, xWidthAvg, wghtRange } = read;
    const bold = slot === 'bold' || slot === 'boldItalic';
    faces.push({
      slot,
      weight: wghtRange ? { min: wghtRange.min, max: wghtRange.max } : bold ? 700 : 400,
      italic: slot === 'italic' || slot === 'boldItalic',
      bytes: file.bytes,
      metrics: { unitsPerEm, ascent, descent, lineGap, xWidthAvg }
    });
  }
  const [regular] = faces;
  return { type: 'ok', faces: faces.map(({ metrics: _metrics, ...face }) => face), metrics: regular.metrics };
}

/**
 * A fresh storage path for a branding file: `<projectId>/project/branding/<random uuid>.<ext>`. The extension is the one of the type detected from the file, never the uploaded name's, and a WOFF2 path matches `BRANDING_FONT_PATH`.
 * @param projectId - The project's id.
 * @param ext - The stored extension.
 * @returns The path, relative to the `public-assets` bucket.
 * @throws When the project id is not a lower-case UUID.
 */
export function brandingObjectPath(projectId: string, ext: BrandingExtension): string {
  return `${brandingPrefix(projectId)}${crypto.randomUUID()}.${ext}`;
}

/**
 * The storage prefix of a project's branding files, relative to the `public-assets` bucket.
 * @param projectId - The project's id.
 * @returns `<projectId>/project/branding/`.
 */
export function brandingPrefix(projectId: string): string {
  if (!LOWERCASE_UUID.test(projectId)) throw new Error('brandingPrefix: the project id is not a lower-case UUID');
  return `${projectId}/project/branding/`;
}

/** A lower-case UUID, the only form a project id takes in a storage path. */
const LOWERCASE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Every branding file a customization references under the project's branding prefix: the light and dark paths of the image slots, of each partner logo and of each of its locale replacements, of each content page's image hero and of each of its locale replacements, and the paths of an uploaded font's faces. A path outside the prefix is not the project's branding file and is left out.
 *
 * The customization may be the stored row as read, unvalidated: a member out of shape contributes the string paths it holds where a valid one would hold them, and nothing else.
 * @param customization - The customization, validated or as read.
 * @param projectId - The project's id.
 * @returns The referenced paths.
 */
export function referencedBrandingPaths(
  customization: StoredCustomization | Readonly<Record<string, unknown>>,
  projectId: string
): Set<string> {
  const prefix = brandingPrefix(projectId);
  const paths: Array<unknown> = [];
  for (const member of IMAGE_SLOTS) {
    const image: unknown = customization[member];
    if (!isPlainObject(image)) continue;
    paths.push(image.path, image.pathDark);
    if (isPlainObject(image.byLocale))
      for (const replacement of Object.values(image.byLocale))
        if (isPlainObject(replacement)) paths.push(replacement.path, replacement.pathDark);
  }
  const partnerLogos: unknown = customization.partnerLogos;
  if (Array.isArray(partnerLogos))
    for (const logo of partnerLogos as Array<unknown>) {
      if (!isPlainObject(logo)) continue;
      paths.push(logo.path, logo.pathDark);
      if (isPlainObject(logo.byLocale))
        for (const image of Object.values(logo.byLocale))
          if (isPlainObject(image)) paths.push(image.path, image.pathDark);
    }
  const pages: unknown = customization.pages;
  if (isPlainObject(pages))
    for (const page of Object.values(pages)) {
      if (!isPlainObject(page) || !isPlainObject(page.hero) || page.hero.type !== 'image') continue;
      const image = page.hero.image;
      if (!isPlainObject(image)) continue;
      paths.push(image.path, image.pathDark);
      if (isPlainObject(image.byLocale))
        for (const localeImage of Object.values(image.byLocale))
          if (isPlainObject(localeImage)) paths.push(localeImage.path, localeImage.pathDark);
    }
  const font: unknown = customization.font;
  if (isPlainObject(font) && font.source === 'upload' && Array.isArray(font.faces))
    for (const face of font.faces as Array<unknown>) if (isPlainObject(face)) paths.push(face.path);
  return new Set(paths.filter((path): path is string => typeof path === 'string' && path.startsWith(prefix)));
}

function ascii(text: string): Array<number> {
  return [...text].map((character) => character.charCodeAt(0));
}

function startsWith(bytes: Uint8Array, signature: ReadonlyArray<number>): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);
}

/**
 * Decode bytes as UTF-8 text.
 * @returns The text, or `undefined` when the bytes are not valid UTF-8.
 */
function decodeText(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}
