/**
 * The form actions of the Admin App's branding page for the colours, the font and the image slots, and the reset of any group, over the shared save path of `brandingSave.ts`, so the route stays a thin gate and the logic is tested with a fake writer.
 */

import { evaluateTheme, isPlainObject, StoredFontSchema } from '@openvaa/app-shared';
import {
  BRANDING_GROUPS,
  FONT_SLOTS,
  isImageSlot,
  isLocalizedSlot,
  isPosterSlot
} from '#lib/admin/branding/brandingGroups.ts';
import { themeInputFromFields } from '#lib/admin/branding/themeForm.ts';
import {
  altOf,
  checkedImages,
  commit,
  IMAGE_VARIANTS,
  invalidAt,
  localeImagesOf,
  localizedFileNames,
  readForSave,
  refused,
  storedImageOf,
  textOf,
  uploadedFileOf,
  withoutLocaleImage
} from './brandingSave';
import { BRANDING_CONTENT_TYPES, brandingObjectPath, describeFontUpload } from './brandingUpload';
import type { BrandingNotice } from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, FontSlot } from '#lib/admin/branding/brandingGroups.ts';
import type {
  BrandingActionInput,
  BrandingActionResult,
  CurrentBranding,
  ImageVariant,
  PendingObject
} from './brandingSave';
import type { UploadedFile } from './brandingUpload';

/** The notice each group's reset shows. */
const RESET_NOTICES: Readonly<Record<BrandingGroup, BrandingNotice>> = {
  colors: 'resetColors',
  font: 'resetFont',
  images: 'resetImages',
  partnerLogos: 'resetPartnerLogos',
  pages: 'resetPages'
};

/**
 * Save the colours: the posted theme replaces the stored `theme`. The dark scheme is stored only when it is set in the form, not derived.
 * @param input - The writer, the project and the form.
 * @returns `colorsSaved`, or `invalid` for a field that is empty or not a colour, `contrast`, or a refusal of the save.
 */
export async function saveColors({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const parsed = themeInputFromFields(stringFields(form));
  if (parsed.type === 'invalid') return refused(400, { type: 'invalid' });
  if (evaluateTheme(parsed.input).failures.length > 0) return refused(400, { type: 'contrast' });

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, theme: parsed.input },
    group: 'colors',
    notice: 'colorsSaved'
  });
}

/**
 * Reset a group to the default: its members are removed from the row, and once the write lands, the files they referenced.
 * @param input - The writer, the project and the form, whose `group` names the group.
 * @returns The group's reset notice, or a refusal.
 */
export async function reset({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const group = form.get('group');
  if (!isBrandingGroup(group)) return refused(400, { type: 'invalid' });
  const members: ReadonlyArray<string> = BRANDING_GROUPS[group];
  const next = Object.fromEntries(
    Object.entries(current.customization).filter(([member]) => !members.includes(member))
  );
  return commit({ writer, projectId, current, next, group, notice: RESET_NOTICES[group] });
}

/**
 * Save the font: the posted font replaces the stored `font`.
 *
 * A stylesheet font is stored with its URL. An upload stores the posted woff2 files as faces with the regular face's metrics; with no file posted, the stored upload font keeps its faces and takes the posted name and style. The files are described, and the whole row validated with their paths, before any is uploaded.
 * @param input - The writer, the project and the form: `fontSource`, `family`, `fontStyle`, `stylesheetUrl` and the files `regular`, `bold`, `italic` and `boldItalic`.
 * @returns `fontSaved`, or `file` naming a refused file, `fontSource` for a missing weight or a refused stylesheet URL, `invalid` naming the font's other issues, or a refusal of the save.
 */
export async function saveFont({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const source = form.get('fontSource');
  const family = textOf(form, 'family');
  const style = textOf(form, 'fontStyle');
  const row: CurrentBranding = current;
  function save(font: Record<string, unknown>, objects: ReadonlyArray<PendingObject> = []) {
    return commit({
      writer,
      projectId,
      current: row,
      next: { ...row.customization, font },
      group: 'font',
      notice: 'fontSaved',
      objects
    });
  }

  if (source === 'stylesheet')
    return save({ source: 'stylesheet', family, style, stylesheetUrl: textOf(form, 'stylesheetUrl') });
  if (source !== 'upload')
    return refused(400, {
      type: 'invalid',
      issues: [{ path: 'font.source', message: 'Expected upload or stylesheet' }]
    });

  const files: Partial<Record<FontSlot, UploadedFile>> = {};
  for (const slot of FONT_SLOTS) {
    const file = await uploadedFileOf(form, slot);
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
 * Save an image slot: a posted light or dark file replaces the stored one, a posted locale file that locale's stored replacement, and a poster's alt text is replaced by the posted one, the empty locales left out. The replacements and alt texts of a locale the project does not offer are kept. A slot needs a light image, posted or stored, and a locale's dark image needs a light image for that locale. Every posted file is checked, and the whole row validated with the new paths, before any is uploaded.
 * @param input - The writer, the project and the form: `slot`, the files `light` and `dark`, for every slot but the favicon the files `locale.<code>.light` and `locale.<code>.dark`, and for a poster `alt.<code>`, each for the locales the project offers.
 * @returns `imageSaved`, or `file` naming a refused file, `invalid`, or a refusal of the save.
 */
export async function saveImage({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  if (!isImageSlot(slot)) return refused(400, { type: 'invalid' });
  const checked = await checkedImages({
    form,
    projectId,
    slot,
    names: isLocalizedSlot(slot) ? localizedFileNames() : IMAGE_VARIANTS,
    targetOf: (file) => ({ kind: 'image', slot, file })
  });
  if (!checked.ok) return checked;
  const { objects } = checked;

  const stored = storedImageOf(slot, current.customization[slot]);
  const path = objects.light?.path ?? stored?.path;
  if (!path) return invalidAt(`${slot}.path`, 'Expected a light image');
  const pathDark = objects.dark?.path ?? stored?.pathDark;
  const locales = localeImagesOf({ objects, stored: stored?.byLocale, path: `${slot}.byLocale` });
  if (!locales.ok) return locales;
  const { byLocale } = locales;
  const kept: Record<string, unknown> = {};
  if (stored && !objects.light) {
    const { path: _path, pathDark: _pathDark, alt, byLocale: _byLocale, ...rest } = stored;
    Object.assign(kept, rest, isPosterSlot(slot) || alt === undefined ? {} : { alt });
  }
  const alt = isPosterSlot(slot) ? altOf(form, stored?.alt) : undefined;
  const image = {
    ...kept,
    path,
    ...(pathDark ? { pathDark } : {}),
    ...(byLocale ? { byLocale } : {}),
    ...(alt ? { alt } : {})
  };

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, [slot]: image },
    group: 'images',
    notice: 'imageSaved',
    objects: Object.values(objects).filter((object) => object !== undefined)
  });
}

/**
 * Remove an image of a slot: the light image removes the slot's member, its dark variant and its replacements per locale with it, because a stored image needs a light path; the dark image removes the variant alone; a locale's replacement goes with its dark image, or that dark image alone. Once the write lands, the removed files are deleted.
 * @param input - The writer, the project and the form: `slot` and `variant`, `light`, `dark`, `locale.<code>` or `locale.<code>.dark`.
 * @returns `imageRemoved`, or `invalid` for an unknown slot or variant or a replacement that is not stored, or a refusal of the save.
 */
export async function removeImage({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const slot = form.get('slot');
  const variant = textOf(form, 'variant');
  if (!isImageSlot(slot)) return refused(400, { type: 'invalid' });
  let next: Readonly<Record<string, unknown>>;
  if (!isImageVariant(variant)) {
    const stored = current.customization[slot];
    const image = isLocalizedSlot(slot) && isPlainObject(stored) ? withoutLocaleImage(stored, variant) : undefined;
    if (!image) return refused(400, { type: 'invalid' });
    next = { ...current.customization, [slot]: image };
  } else if (variant === 'light') {
    next = Object.fromEntries(Object.entries(current.customization).filter(([member]) => member !== slot));
  } else {
    const stored = storedImageOf(slot, current.customization[slot]);
    if (stored) {
      const { pathDark: _pathDark, ...rest } = stored;
      next = { ...current.customization, [slot]: rest };
    } else next = current.customization;
  }
  return commit({ writer, projectId, current, next, group: 'images', notice: 'imageRemoved' });
}

/** Whether a form value names an image variant. */
function isImageVariant(value: unknown): value is ImageVariant {
  return typeof value === 'string' && (IMAGE_VARIANTS as ReadonlyArray<string>).includes(value);
}

/** Whether a form value names a branding group. */
function isBrandingGroup(value: unknown): value is BrandingGroup {
  return typeof value === 'string' && Object.hasOwn(BRANDING_GROUPS, value);
}

/** The form's string fields by name. */
function stringFields(form: FormData): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [name, value] of form.entries()) if (typeof value === 'string') fields[name] = value;
  return fields;
}
