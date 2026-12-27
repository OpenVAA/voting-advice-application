/**
 * What the Commands on the branding do for the colours, the font and the image slots, and the reset of any group, over the shared save path of `brandingSave.ts`.
 */

import { evaluateTheme, isPlainObject, StoredFontSchema } from '@openvaa/app-shared';
import { BRANDING_GROUPS, FONT_SLOTS, isLocalizedSlot, isPosterSlot } from '#lib/admin/branding/brandingGroups.ts';
import { IMAGE_VARIANTS } from '#lib/admin/branding/imageFileName.ts';
import {
  altOf,
  checkedImages,
  commit,
  localizedFileNames,
  nextImageOf,
  readForSave,
  refused,
  storedImageOf,
  uploadedFileOf,
  withoutImageVariant
} from './brandingSave';
import { BRANDING_CONTENT_TYPES, brandingObjectPath, describeFontUpload } from './brandingUpload';
import type { BrandingNotice } from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, FontSlot } from '#lib/admin/branding/brandingGroups.ts';
import type { BRANDING_COMMANDS } from '#lib/commands/admin/branding.ts';
import type { CommandInput } from '#lib/commands/index.ts';
import type { BrandingActionResult, BrandingAdmin, CurrentBranding, PendingObject } from './brandingSave';
import type { UploadedFile } from './brandingUpload';

type Input<TCommand extends keyof typeof BRANDING_COMMANDS> = CommandInput<(typeof BRANDING_COMMANDS)[TCommand]>;

/** The notice each group's reset shows. */
const RESET_NOTICES: Readonly<Record<BrandingGroup, BrandingNotice>> = {
  colors: 'resetColors',
  font: 'resetFont',
  images: 'resetImages',
  partnerLogos: 'resetPartnerLogos',
  pages: 'resetPages'
};

/**
 * Save the colours: the given theme replaces the stored one.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `colorsSaved`, or `contrast`, or a refusal of the save.
 */
export async function saveColors(
  { writer, projectId }: BrandingAdmin,
  { theme, expectedVersion }: Input<'saveColors'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  if (evaluateTheme(theme).failures.length > 0) return refused(400, { type: 'contrast' });

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, theme },
    group: 'colors',
    notice: 'colorsSaved'
  });
}

/**
 * Reset a group to the default: its members are removed from the row, and once the write lands, the files they referenced.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns The group's reset notice, or a refusal.
 */
export async function resetBranding(
  { writer, projectId }: BrandingAdmin,
  { group, expectedVersion }: Input<'resetBranding'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const members: ReadonlyArray<string> = BRANDING_GROUPS[group];
  const next = Object.fromEntries(
    Object.entries(current.customization).filter(([member]) => !members.includes(member))
  );
  return commit({ writer, projectId, current, next, group, notice: RESET_NOTICES[group] });
}

/**
 * Save the font: the given font replaces the stored one.
 *
 * A stylesheet font is stored with its URL. An upload stores the given woff2 files as faces with the regular face's metrics; with no file given, the stored upload font keeps its faces and takes the given name and style. The files are described, and the whole row validated with their paths, before any is uploaded.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `fontSaved`, or `file` naming a refused file, `fontSource` for a missing weight or a refused stylesheet URL, `invalid` naming the font's other issues, or a refusal of the save.
 */
export async function saveFont(
  { writer, projectId }: BrandingAdmin,
  { font, expectedVersion }: Input<'saveFont'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const { family, style } = font;
  const row: CurrentBranding = current;
  function save(next: Record<string, unknown>, objects: ReadonlyArray<PendingObject> = []) {
    return commit({
      writer,
      projectId,
      current: row,
      next: { ...row.customization, font: next },
      group: 'font',
      notice: 'fontSaved',
      objects
    });
  }

  if (font.source === 'stylesheet') return save(font);

  const files: Partial<Record<FontSlot, UploadedFile>> = {};
  for (const slot of FONT_SLOTS) {
    const file = await uploadedFileOf(font.files[slot]);
    if (file) files[slot] = file;
  }
  if (Object.keys(files).length === 0) {
    const stored = StoredFontSchema.safeParse(current.customization.font);
    if (!stored.success || stored.data.source !== 'upload')
      return refused(400, { type: 'fontSource', reason: 'fontWeights' });
    return save({ ...stored.data, family, style });
  }

  const described = describeFontUpload(files);
  if (described.type === 'refused')
    return refused(
      400,
      described.reason === 'fontWeights'
        ? { type: 'fontSource', reason: 'fontWeights' }
        : { type: 'file', reason: described.reason, target: { kind: 'font', file: described.file } }
    );
  const objects = described.faces.map(({ bytes }) => ({
    path: brandingObjectPath(projectId, 'woff2'),
    bytes,
    contentType: BRANDING_CONTENT_TYPES.woff2
  }));
  const faces = described.faces.map(({ weight, italic }, index) => ({
    path: objects[index].path,
    weight,
    ...(italic ? { italic } : {})
  }));
  return save({ source: 'upload', family, style, faces, metrics: described.metrics }, objects);
}

/**
 * Save an image slot: a given light or dark file replaces the stored one, a given locale file that locale's stored replacement, and a poster's alt text as `altOf` reads it. The replacements of a locale the project does not offer are kept. A slot needs a light image, given or stored, and a locale's dark image needs a light image for that locale. Every given file is checked, and the whole row validated with the new paths, before any is uploaded.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload. Only a slot that takes them may have a locale's files, and only of a locale the project offers.
 * @returns `imageSaved`, or `file` naming a refused file, `invalid`, or a refusal of the save.
 */
export async function saveBrandingImage(
  { writer, projectId }: BrandingAdmin,
  { slot, files, alt, expectedVersion }: Input<'saveBrandingImage'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const checked = await checkedImages({
    files,
    projectId,
    slot,
    names: isLocalizedSlot(slot) ? localizedFileNames() : IMAGE_VARIANTS,
    targetOf: (file) => ({ kind: 'image', slot, file })
  });
  if (!checked.ok) return checked;
  const { objects } = checked;

  const stored = storedImageOf(slot, current.customization[slot]);
  const next = nextImageOf({
    objects,
    stored,
    path: slot,
    alt: isPosterSlot(slot) ? altOf(alt, stored?.alt) : undefined
  });
  if (!next.ok) return next;

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, [slot]: next.image },
    group: 'images',
    notice: 'imageSaved',
    objects: Object.values(objects).filter((object) => object !== undefined)
  });
}

/**
 * Remove an image of a slot: the light image removes the slot's member, its dark variant and its replacements per locale with it, because a stored image needs a light path; the dark image removes the variant alone; a locale's replacement goes with its dark image, or that dark image alone. Once the write lands, the removed files are deleted.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload, whose `variant` is `light`, `dark`, `locale.<code>.light` or `locale.<code>.dark`.
 * @returns `imageRemoved`, or `invalid` for an unknown variant or a dark image or replacement that is not stored, or a refusal of the save.
 */
export async function removeBrandingImage(
  { writer, projectId }: BrandingAdmin,
  { slot, variant, expectedVersion }: Input<'removeBrandingImage'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  let next: Readonly<Record<string, unknown>>;
  if (variant === 'light') {
    next = Object.fromEntries(Object.entries(current.customization).filter(([member]) => member !== slot));
  } else {
    const stored = current.customization[slot];
    const slotHasVariant = variant === 'dark' || isLocalizedSlot(slot);
    const image = slotHasVariant && isPlainObject(stored) ? withoutImageVariant(stored, variant) : undefined;
    if (!image) return refused(400, { type: 'invalid' });
    next = { ...current.customization, [slot]: image };
  }
  return commit({ writer, projectId, current, next, group: 'images', notice: 'imageRemoved' });
}
