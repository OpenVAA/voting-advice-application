/**
 * What the Commands on the partner logos do, over the same writer and the same save path as the other groups.
 *
 * One request saves, moves or removes one entry of the ordered `partnerLogos` list. An entry is addressed by its `id`, a UUID given when it is created, so a form stays bound to its entry while the list is reordered. A new entry is appended, and the list holds at most `PARTNER_LOGOS_MAX` entries.
 *
 * The safety order is the image slots': the row is read and a save made on another version is refused before any file is read; every given file is checked by its bytes and size; the whole row is validated with `validateStoredCustomization`, which also refuses a link that is not `http:` or `https:`; only then are the files uploaded; and once the write lands, the files the previous row referenced and the new one does not are removed.
 */

import { isPlainObject, PARTNER_LOGOS_MAX } from '@openvaa/app-shared';
import {
  altOf,
  checkedImages,
  commit,
  localizedFileNames,
  nextImageOf,
  readForSave,
  refused,
  withoutImageVariant
} from './brandingSave';
import type { BRANDING_COMMANDS } from '#lib/commands/admin/branding.ts';
import type { CommandInput } from '#lib/commands/index.ts';
import type { BrandingActionResult, BrandingAdmin, CurrentBranding } from './brandingSave';

type Input<TCommand extends keyof typeof BRANDING_COMMANDS> = CommandInput<(typeof BRANDING_COMMANDS)[TCommand]>;

/** A stored entry as read, unvalidated. */
type RawEntry = Record<string, unknown>;

/**
 * Save one partner logo: create it when no `id` is given, or update the entry with that `id`. A given file replaces the stored one of its variant, the alt text is read as `altOf` does, and a given link replaces the stored one, an empty one removing it. The images of a locale the project does not offer are kept. A new light file of a locale drops that image's stored size and focal point, which described the old file. A new entry needs a light file, and a locale's dark image needs a light image for that locale, given or stored.
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `partnerLogoSaved`, or `file` naming a refused file, `invalid`, or a refusal of the save.
 */
export async function savePartnerLogo(
  { writer, projectId }: BrandingAdmin,
  { id, files, alt, href, expectedVersion }: Input<'savePartnerLogo'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const list = storedList(current);
  let index: number;
  let stored: RawEntry | undefined;
  if (id) {
    index = indexOf(list, id);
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
    files,
    projectId,
    slot: 'partnerLogo',
    names: localizedFileNames(),
    targetOf: (file) => ({ kind: 'partnerLogo', file })
  });
  if (!checked.ok) return checked;
  const { objects } = checked;

  const image = nextImageOf({
    objects,
    stored,
    path: `partnerLogos.${index}`,
    alt: altOf(alt, stored?.alt)
  });
  if (!image.ok) return image;
  const link = href ?? stored?.href;
  const next = [...list];
  next[index] = { id: id ?? crypto.randomUUID(), ...image.image, ...(link ? { href: link } : {}) };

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
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `partnerLogoMoved`, or `invalid`, or a refusal of the save.
 */
export async function movePartnerLogo(
  { writer, projectId }: BrandingAdmin,
  { id, direction, expectedVersion }: Input<'movePartnerLogo'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, id);
  const target = direction === 'up' ? index - 1 : index + 1;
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
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `partnerLogoRemoved`, or `invalid`, or a refusal of the save.
 */
export async function removePartnerLogo(
  { writer, projectId }: BrandingAdmin,
  { id, expectedVersion }: Input<'removePartnerLogo'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, id);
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
 * @param admin - The writer and the project.
 * @param payload - The Command's payload.
 * @returns `imageRemoved`, or `invalid` for an unknown entry or variant or an image the entry does not hold, or a refusal of the save.
 */
export async function removePartnerLogoImage(
  { writer, projectId }: BrandingAdmin,
  { id, variant, expectedVersion }: Input<'removePartnerLogoImage'>
): Promise<BrandingActionResult> {
  const current = await readForSave(writer, expectedVersion);
  if (!current.ok) return current;

  const list = storedList(current);
  const index = indexOf(list, id);
  if (index < 0) return refused(400, { type: 'invalid' });
  const entry = withoutImageVariant(list[index], variant);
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
  return list.findIndex((entry) => entry.id === id);
}

/** The row with the list replaced, the member left out when the list is empty. */
function withList(current: CurrentBranding, list: Array<RawEntry>): Readonly<Record<string, unknown>> {
  const { partnerLogos: _partnerLogos, ...rest } = current.customization;
  return list.length > 0 ? { ...rest, partnerLogos: list } : rest;
}
