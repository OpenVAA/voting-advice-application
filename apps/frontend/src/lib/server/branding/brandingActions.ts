/**
 * The logic of the Admin App's branding page: its load and its form actions, over a writer the caller passes, so the route stays a thin gate and the logic is tested with a fake.
 *
 * Every save reads the stored row afresh, refuses a form loaded on another version, merges its one group into the row, validates the whole result with `validateStoredCustomization` and writes it on the version it was loaded with. Members outside the group are kept as they are, and an invalid one refuses the save, because the write would store it again. A file is uploaded only once every check that can refuse it has passed; when the write then does not land the new files are removed, and when it does the files the previous row referenced and the new one does not are removed.
 */

import {
  CustomizationValidationError,
  evaluateTheme,
  log,
  StoredFontSchema,
  StoredImageSchema,
  StoredPosterSchema,
  ThemeInputSchema,
  validateStoredCustomization
} from '@openvaa/app-shared';
import { BRANDING_GROUPS, IMAGE_SLOTS, issuesOutsideGroup } from '#lib/admin/branding/brandingGroups.ts';
import { themeFormValues, themeInputFromFields } from '#lib/admin/branding/themeForm.ts';
import { toPublicAssetUrl } from '#lib/api/adminWriter.ts';
import { referencedBrandingPaths } from './brandingUpload';
import type { CustomizationValidationIssue, StoredCustomization } from '@openvaa/app-shared';
import type {
  BrandingActionFailure,
  BrandingActionSuccess,
  BrandingNotice
} from '#lib/admin/branding/brandingAction.type.ts';
import type { BrandingGroup, ImageSlot } from '#lib/admin/branding/brandingGroups.ts';
import type { ThemeFormValues } from '#lib/admin/branding/themeForm.ts';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/** The prefix of every record this module logs. */
const LOG_PREFIX = '[Admin App branding]';

/**
 * The admin writer methods the branding page uses.
 */
export type BrandingWriter = Pick<
  ReturnType<typeof createAdminWriter>,
  'getBranding' | 'saveBranding' | 'uploadBrandingObject' | 'removeBrandingObjects' | 'callerMayOnProject'
>;

/**
 * What an action is given: the request's writer, the project it is scoped to and the posted form.
 */
export type BrandingActionInput = {
  writer: BrandingWriter;
  projectId: string;
  form: FormData;
};

/**
 * What an action answers: the success the page receives, or a refusal with the status the route fails with.
 */
export type BrandingActionResult =
  { ok: true; data: BrandingActionSuccess } | { ok: false; status: 400 | 403 | 409 | 500; data: BrandingActionFailure };

/**
 * The stored font, summarised for the page's current-state line.
 */
export type BrandingFontSummary =
  | { source: 'upload'; family: string; style: 'sans' | 'serif'; faces: number }
  | { source: 'stylesheet'; family: string; style: 'sans' | 'serif'; stylesheetUrl: string };

/**
 * One stored image slot for the page: the public URLs of its light and dark images, and a poster's alt text by locale.
 */
export type BrandingImageSummary = {
  url: string | null;
  urlDark: string | null;
  alt: Record<string, string> | null;
};

/**
 * The branding page's data.
 *
 * - `mayEdit` false: the caller may not edit the project's settings, and nothing was read
 * - `loadFailed`: the row could not be read
 * - otherwise the row's version, the colour form's values, the font and images as stored, whether each group holds anything, and every issue of the stored row; a member that does not validate is shown as absent
 */
export type BrandingPageData =
  | { mayEdit: false; loadFailed: false }
  | { mayEdit: true; loadFailed: true }
  | {
      mayEdit: true;
      loadFailed: false;
      version: string | null;
      colours: ThemeFormValues;
      font: BrandingFontSummary | null;
      images: Record<ImageSlot, BrandingImageSummary>;
      customized: Record<BrandingGroup, boolean>;
      invalidMembers: Array<CustomizationValidationIssue>;
    };

/** The notice each group's reset shows. */
const RESET_NOTICES: Readonly<Record<BrandingGroup, BrandingNotice>> = {
  colours: 'resetColours',
  font: 'resetFont',
  images: 'resetImages'
};

/** The posters, whose alt text is stored by locale. */
const POSTER_SLOTS: ReadonlySet<ImageSlot> = new Set(['poster', 'contestantPoster']);

/**
 * Load the branding page: ask whether the caller may edit the project's settings, and only then read the row.
 * @param options.writer - The request's writer.
 * @param options.supabaseUrl - The Supabase API URL the image URLs are built on.
 * @returns The page's data.
 */
export async function loadBranding({
  writer,
  supabaseUrl
}: {
  writer: BrandingWriter;
  supabaseUrl: string;
}): Promise<BrandingPageData> {
  if (!(await writer.callerMayOnProject('project.edit_app_settings').catch(() => false)))
    return { mayEdit: false, loadFailed: false };
  const current = await readBranding(writer);
  if (current.type !== 'ok') return { mayEdit: true, loadFailed: true };
  const { customization, version } = current;

  const theme = ThemeInputSchema.safeParse(customization.theme);
  const images = Object.fromEntries(
    IMAGE_SLOTS.map((slot) => [slot, imageSummary(slot, customization[slot], supabaseUrl)])
  ) as Record<ImageSlot, BrandingImageSummary>;
  const customized = Object.fromEntries(
    (Object.keys(BRANDING_GROUPS) as Array<BrandingGroup>).map((group) => [
      group,
      BRANDING_GROUPS[group].some((member) => customization[member] !== undefined && customization[member] !== null)
    ])
  ) as Record<BrandingGroup, boolean>;

  return {
    mayEdit: true,
    loadFailed: false,
    version,
    colours: themeFormValues(theme.success ? theme.data : undefined),
    font: fontSummary(customization.font),
    images,
    customized,
    invalidMembers: issuesOf(customization)
  };
}

/**
 * Save the colours: the posted theme replaces the stored `theme`. The dark scheme is stored only when it is set in the form, not derived.
 * @param input - The writer, the project and the form.
 * @returns `coloursSaved`, or `invalid` naming the colour fields at fault, `contrast` with the failing pairs, or a refusal of the save.
 */
export async function saveColours({ writer, projectId, form }: BrandingActionInput): Promise<BrandingActionResult> {
  const current = await readForSave(writer, form);
  if (!current.ok) return current;

  const parsed = themeInputFromFields(stringFields(form));
  if (parsed.type === 'invalid') return refused(400, { type: 'invalid', fields: parsed.fields });
  const { failures } = evaluateTheme(parsed.input);
  if (failures.length > 0) return refused(400, { type: 'contrast', failures: [...failures] });

  return commit({
    writer,
    projectId,
    current,
    next: { ...current.customization, theme: parsed.input },
    group: 'colours',
    notice: 'coloursSaved'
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
 * The stored row as a save reads it, with the version the form posted.
 */
type CurrentBranding = {
  ok: true;
  customization: Readonly<Record<string, unknown>>;
  version: string | null;
};

/**
 * Read the row for a save, and refuse the save when the row's version is not the one the form was loaded with.
 * @returns The row, or `changed` (409) or `error` (500).
 */
async function readForSave(
  writer: BrandingWriter,
  form: FormData
): Promise<CurrentBranding | Extract<BrandingActionResult, { ok: false }>> {
  const expected = versionOf(form);
  const current = await readBranding(writer);
  if (current.type !== 'ok') return internalError('getBranding');
  if (current.version !== expected) return refused(409, { type: 'changed' });
  return { ok: true, customization: current.customization, version: current.version };
}

/**
 * Validate the next row and write it on the version it was read with.
 *
 * Every refusal removes `uploads`, the files uploaded for this save. A write that lands removes the files the previous row referenced and the next one does not.
 * @param options.current - The row as read.
 * @param options.next - The row to write.
 * @param options.group - The group being saved, which decides whether an invalid member is the form's or the row's.
 * @param options.notice - The notice a landed write answers.
 * @param options.uploads - The paths uploaded for this save.
 */
async function commit({
  writer,
  projectId,
  current,
  next,
  group,
  notice,
  uploads = []
}: {
  writer: BrandingWriter;
  projectId: string;
  current: CurrentBranding;
  next: Readonly<Record<string, unknown>>;
  group: BrandingGroup;
  notice: BrandingNotice;
  uploads?: ReadonlyArray<string>;
}): Promise<BrandingActionResult> {
  const checked = checkCustomization(next, group);
  if (!checked.ok) {
    await removeObjects(writer, uploads);
    return checked;
  }
  const outcome = await writer.saveBranding(checked.customization, current.version).catch(() => ({
    type: 'failure' as const
  }));
  if (outcome.type !== 'saved') await removeObjects(writer, uploads);
  switch (outcome.type) {
    case 'saved': {
      const kept = referencedBrandingPaths(checked.customization, projectId);
      const replaced = [...referencedBrandingPaths(current.customization, projectId)].filter((path) => !kept.has(path));
      await removeObjects(writer, replaced);
      return { ok: true, data: { type: 'saved', notice, version: outcome.version } };
    }
    case 'changed':
      return refused(409, { type: 'changed' });
    case 'forbidden':
      return refused(403, { type: 'forbidden' });
    case 'failure':
      return internalError('saveBranding');
  }
}

/**
 * Validate a whole row as a save of `group` would write it.
 * @returns The validated row, or `invalidStored` naming the issues outside the group, `file` with `stylesheetUrl` for a refused stylesheet URL, or `invalid` naming the rest.
 */
function checkCustomization(
  next: Readonly<Record<string, unknown>>,
  group: BrandingGroup
): { ok: true; customization: StoredCustomization } | Extract<BrandingActionResult, { ok: false }> {
  const issues = issuesOf(next);
  if (issues.length === 0) return { ok: true, customization: validateStoredCustomization(next) };
  const outside = issuesOutsideGroup(issues, group);
  if (outside.length > 0) return refused(400, { type: 'invalidStored', issues: outside });
  if (issues.some(({ path }) => path === 'font.stylesheetUrl'))
    return refused(400, { type: 'file', reason: 'stylesheetUrl' });
  return refused(400, { type: 'invalid', issues });
}

/**
 * The issues `validateStoredCustomization` names for a row, none when it validates.
 */
function issuesOf(customization: unknown): Array<CustomizationValidationIssue> {
  try {
    validateStoredCustomization(customization);
    return [];
  } catch (error) {
    if (error instanceof CustomizationValidationError) return [...error.issues];
    throw error;
  }
}

/** Read the row, a throw answered as a failure. */
async function readBranding(writer: BrandingWriter): ReturnType<BrandingWriter['getBranding']> {
  return writer.getBranding().catch(() => ({ type: 'failure' as const }));
}

/** Remove branding files, best effort; the writer logs a failure. */
async function removeObjects(writer: BrandingWriter, paths: ReadonlyArray<string>): Promise<void> {
  if (paths.length === 0) return;
  await writer.removeBrandingObjects(paths).catch(() => undefined);
}

/** The stored font, summarised, or null when none is stored or it does not validate. */
function fontSummary(stored: unknown): BrandingFontSummary | null {
  const parsed = StoredFontSchema.safeParse(stored);
  if (!parsed.success) return null;
  const font = parsed.data;
  return font.source === 'upload'
    ? { source: 'upload', family: font.family, style: font.style, faces: font.faces.length }
    : { source: 'stylesheet', family: font.family, style: font.style, stylesheetUrl: font.stylesheetUrl };
}

/** A stored image slot, summarised; a slot out of shape is shown as empty. */
function imageSummary(slot: ImageSlot, stored: unknown, supabaseUrl: string): BrandingImageSummary {
  const empty = { url: null, urlDark: null, alt: null };
  if (POSTER_SLOTS.has(slot)) {
    const poster = StoredPosterSchema.safeParse(stored);
    if (!poster.success) return empty;
    return {
      url: toPublicAssetUrl(poster.data.path, supabaseUrl),
      urlDark: poster.data.pathDark ? toPublicAssetUrl(poster.data.pathDark, supabaseUrl) : null,
      alt: poster.data.alt ?? null
    };
  }
  const image = StoredImageSchema.safeParse(stored);
  if (!image.success) return empty;
  return {
    url: toPublicAssetUrl(image.data.path, supabaseUrl),
    urlDark: image.data.pathDark ? toPublicAssetUrl(image.data.pathDark, supabaseUrl) : null,
    alt: null
  };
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

/** The version the form was loaded with, null when it was loaded with no row. */
function versionOf(form: FormData): string | null {
  const value = form.get('expectedVersion');
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function refused(
  status: 400 | 403 | 409 | 500,
  data: BrandingActionFailure
): Extract<BrandingActionResult, { ok: false }> {
  return { ok: false, status, data };
}

function internalError(call: string): Extract<BrandingActionResult, { ok: false }> {
  log.error(`${LOG_PREFIX} An action did not complete.`, { call });
  return refused(500, { type: 'error' });
}
