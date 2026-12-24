/**
 * The partner logo actions of the Admin App's branding page, over the same writer and the same save path as the other groups.
 *
 * One request saves, moves or removes one entry of the ordered `partnerLogos` list. An entry is addressed by its `id`, a UUID given when it is created, so a form stays bound to its entry while the list is reordered. A new entry is appended, and the list holds at most `PARTNER_LOGOS_MAX` entries.
 *
 * The safety order is the image slots': the row is read and a form loaded on another version is refused before any file is read; every posted file is checked by its bytes and size; the whole row is validated with `validateStoredCustomization`, which also refuses a link that is not `http:` or `https:`; only then are the files uploaded; and once the write lands, the files the previous row referenced and the new one does not are removed.
 */

import { isPlainObject, PARTNER_LOGOS_MAX } from '@openvaa/app-shared';
import {
  altOf,
  checkedImages,
  commit,
  invalidAt,
  localeImagesOf,
  localizedFileNames,
  readForSave,
  refused,
  stringOf,
  textOf,
  withoutLocaleImage
} from './brandingSave';
import type { BrandingActionInput, BrandingActionResult, CurrentBranding } from './brandingSave';

/** A stored entry as read, unvalidated. */
type RawEntry = Record<string, unknown>;

/**
 * Save one partner logo: create it when the form names no `id`, or update the entry with that `id`. A posted file replaces the stored one of its variant; the alt text and the link are replaced by the posted ones, the empty ones left out. The images and alt texts of a locale the project does not offer are kept. A new light file of a locale drops that image's stored size and focal point, which described the old file. A new entry needs a light file, and a locale's dark image needs a light image for that locale, posted or stored.
 * @param input - The writer, the project and the form: `id`, the files `light`, `dark`, `locale.<code>.light` and `locale.<code>.dark` for each locale the project offers, `alt.<code>` and `href`.
 * @returns `partnerLogoSaved`, or `file` naming a refused file, `invalid`, or a refusal of the save.
 */
export async function savePartnerLogo({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const list = storedList(current);
  const postedId = textOf(form, 'id');
  let index: number;
  let stored: RawEntry | undefined;
  if (postedId) {
    index = indexOf(list, postedId);
    if (index < 0) return refused(400, { type: 'invalid' });
    stored = list[index];
  } else {
    if (list.length >= PARTNER_LOGOS_MAX)
      return refused(400, {
        type: 'invalid',
        issues: [{ path: 'partnerLogos', message: `At most ${PARTNER_LOGOS_MAX} partner logos` }]
      });
    index = list.length;
  }

  const checked = await checkedImages({
    form,
    projectId,
    slot: 'partnerLogo',
    names: localizedFileNames(),
    targetOf: (file) => ({ kind: 'partnerLogo', file })
  });
  if (!checked.ok) return checked;
  const { objects } = checked;

  const path = objects.light?.path ?? stringOf(stored?.path);
  if (!path) return invalidAt(`partnerLogos.${index}.path`, 'Expected a light image');
  const pathDark = objects.dark?.path ?? stringOf(stored?.pathDark);

  const locales = localeImagesOf({ objects, stored: stored?.byLocale, path: `partnerLogos.${index}.byLocale` });
  if (!locales.ok) return locales;
  const { byLocale } = locales;

  const alt = altOf(form, stored?.alt);
  const href = textOf(form, 'href');
  const entry = {
    id: postedId || crypto.randomUUID(),
    path,
    ...(pathDark ? { pathDark } : {}),
    ...(byLocale ? { byLocale } : {}),
    ...(alt ? { alt } : {}),
    ...(href ? { href } : {})
  };
  const next = [...list];
  next[index] = entry;

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, partnerLogos: next },
    group: 'partnerLogos',
    notice: 'partnerLogoSaved',
    objects: Object.values(objects).filter((object) => object !== undefined)
  });
}

/**
 * Move one partner logo a place up or down the list. Moving the first entry up or the last one down is refused.
 * @param input - The writer, the project and the form: `id` and `direction`, `up` or `down`.
 * @returns `partnerLogoMoved`, or `invalid`, or a refusal of the save.
 */
export async function movePartnerLogo({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, textOf(form, 'id'));
  const direction = textOf(form, 'direction');
  const target = direction === 'up' ? index - 1 : direction === 'down' ? index + 1 : -1;
  if (index < 0 || target < 0 || target >= list.length) return refused(400, { type: 'invalid' });
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, partnerLogos: next },
    group: 'partnerLogos',
    notice: 'partnerLogoMoved'
  });
}

/**
 * Remove one partner logo; with the last one the `partnerLogos` member goes. Once the write lands, the entry's files are deleted.
 * @param input - The writer, the project and the form: `id`.
 * @returns `partnerLogoRemoved`, or `invalid`, or a refusal of the save.
 */
export async function removePartnerLogo({
  writer,
  projectId,
  form
}: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, textOf(form, 'id'));
  if (index < 0) return refused(400, { type: 'invalid' });
  return commit({
    writer,
    projectId,
    current,
    next: withList(current, list.toSpliced(index, 1)),
    group: 'partnerLogos',
    notice: 'partnerLogoRemoved'
  });
}

/**
 * Remove one image of a partner logo: its dark image, a locale's replacement (with that locale's dark image), or a locale's dark image. The light image is removed only with the entry. Once the write lands, the removed files are deleted.
 * @param input - The writer, the project and the form: `id` and `variant`, `dark`, `locale.<code>` or `locale.<code>.dark`.
 * @returns `imageRemoved`, or `invalid` for an unknown entry or variant or an image the entry does not hold, or a refusal of the save.
 */
export async function removePartnerLogoImage({
  writer,
  projectId,
  form
}: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, textOf(form, 'id'));
  if (index < 0) return refused(400, { type: 'invalid' });
  const stored = list[index];
  const variant = textOf(form, 'variant');
  let entry: RawEntry | undefined;
  if (variant === 'dark') {
    const { pathDark, ...rest } = stored;
    entry = pathDark === undefined ? undefined : rest;
  } else entry = withoutLocaleImage(stored, variant);
  if (!entry) return refused(400, { type: 'invalid' });

  const next = [...list];
  next[index] = entry;
  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, partnerLogos: next },
    group: 'partnerLogos',
    notice: 'imageRemoved'
  });
}

/** The stored list as read: the entries that are objects, or none when the member is absent or not a list. */
function storedList(current: CurrentBranding): Array<RawEntry> {
  const stored = current.customization.partnerLogos;
  return Array.isArray(stored) ? (stored as Array<unknown>).filter(isPlainObject) : [];
}

/** The index of the entry with an id, or -1. */
function indexOf(list: ReadonlyArray<RawEntry>, id: string): number {
  return id ? list.findIndex((entry) => entry.id === id) : -1;
}

/** The row with the list replaced, the member left out when the list is empty. */
function withList(current: CurrentBranding, list: Array<RawEntry>): Readonly<Record<string, unknown>> {
  const { partnerLogos: _partnerLogos, ...rest } = current.customization;
  return list.length > 0 ? { ...rest, partnerLogos: list } : rest;
}
