import {
  defineInterchangeFormat,
  ENTITY_FORMAT,
  isPlainObject,
  ORGANIZATION_COLLECTION,
  PROJECT_FORMAT,
  STRUCTURE_FORMAT,
  supportedLocaleCodes
} from '@openvaa/app-shared';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { storedTextsOf } from '#lib/admin/texts/storedTexts.ts';
import { getFallbackDefaultLocale } from '#lib/i18n/index.ts';
import { effectiveProjectLocales } from '#lib/i18n/projectLocales.ts';
import { externalIdLookup } from './collectionImport';
import { importProject } from './projectContent';
import { questionReader } from './questionReader';
import { readStoredRows } from './storedRows';
import type { ImportIssue } from '#lib/admin/collections/import/importPlan.type.ts';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { AdminWriter, ProjectSettings, SaveSettingsOutcome, TextOverrides } from '#lib/api/adminWriter.ts';
import type { ProjectImportOutcome } from './projectContent';
import type { QuestionReadWriter } from './questionReader';
import type { StoredRead } from './storedRows';

/**
 * The copy of a project's set-up into another project, for server code of any kind. Each part is written on its own and as a whole, under the caller's own permissions in both projects. Rows are matched by external id and nothing is deleted, so a copy can be made again: it then changes only what differs from the source.
 *
 * Of the entities only the organizations can be copied, as they are in themselves: candidates, nominations, answers, invitations and accounts are never copied. Neither are images, the branding, and the settings and texts that belong to the source alone ({@link OWN_SETTINGS}).
 */

/** What can be copied, in the order it is: the questions name the elections, and the settings name both. */
export const PROJECT_COPY_PARTS = ['structure', 'questions', 'organizations', 'settings', 'texts'] as const;

/** A part of a project that can be copied. */
export type ProjectCopyPart = (typeof PROJECT_COPY_PARTS)[number];

/** What a copy reads of its source: a writer of the source project does it, and so does a template. */
export type ProjectCopySource = QuestionReadWriter &
  Pick<AdminWriter, 'getStoredCustomization' | 'getStoredSettings' | 'listCollectionRows'> & {
    getProjectSettings: () => Promise<
      { type: 'success'; project: Pick<ProjectSettings, 'default_locale' | 'locales'> } | { type: 'failure' }
    >;
  };

/** What is copied from, the caller's writer of the project copied into, and the parts to copy. */
export type ProjectCopyOptions = {
  source: ProjectCopySource;
  target: AdminWriter;
  parts: ReadonlyArray<ProjectCopyPart>;
};

/**
 * Why a part was not copied, in which case nothing of it was.
 * - `answered`: it would change what an answered question of the target asks.
 * - `changed`: the target was changed while it was copied.
 * - `languages`: the projects have no language in common.
 * - `unfit`: the source holds something that the target cannot take.
 */
export type ProjectCopyFailure = 'answered' | 'changed' | 'forbidden' | 'languages' | 'unfit' | 'failure';

/**
 * The outcome of one part.
 * - `copied`, `unchanged`: `drafts`, how many published categories and questions arrived as drafts because they lack something a published one needs in the target, such as a name in each of its languages, `images`, how many images were left out, `locales`, the languages of the source that the target does not offer and whose texts were left out, and `references`, how many references were left out because the target does not have the election, constituency or question they name.
 * - `failed`: why, with nothing of the part written.
 * - `skipped`: not tried, because a part before it failed.
 */
export type ProjectCopyPartOutcome =
  | { type: 'copied' | 'unchanged'; drafts: number; images: number; locales: Array<string>; references: number }
  | { type: 'failed'; reason: ProjectCopyFailure }
  | { type: 'skipped' };

/** What became of each part, in the order of {@link PROJECT_COPY_PARTS}. */
export type ProjectCopyResult = Array<{ part: ProjectCopyPart; outcome: ProjectCopyPartOutcome }>;

/** The settings that are not copied: who may use the app now, the project's own contact and sender name, and the downstream's own member. */
export const OWN_SETTINGS: ReadonlyArray<string> = ['access', 'admin', 'ext', 'headerStyle', 'mail'];

/** The entity format with the organizations alone, so that no other entity is read or can stop the copy. */
export const ORGANIZATION_FORMAT = defineInterchangeFormat({
  format: ENTITY_FORMAT.format,
  version: ENTITY_FORMAT.version,
  collections: { organizations: ORGANIZATION_COLLECTION }
});

/** A value that refers to a row the target does not have. */
const MISSING = Symbol('missing');

type Failed = Extract<ProjectCopyPartOutcome, { type: 'failed' }>;

/** The languages of a copy: those of the target, its default first, and those of the source that it leaves out. */
type CopyLocales = { locales: Array<string>; left: Array<string> };

/**
 * Copy parts of one project into another. The copy stops at the first part that fails.
 * @param options - See {@link ProjectCopyOptions}.
 */
export async function copyProject({ source, target, parts }: ProjectCopyOptions): Promise<ProjectCopyResult> {
  const copy = {
    structure: copyStructure,
    questions: copyQuestions,
    organizations: copyOrganizations,
    settings: copySettings,
    texts: copyTexts
  };
  const locales = await copyLocales(source, target);
  const result: ProjectCopyResult = [];
  let stopped = false;
  for (const part of PROJECT_COPY_PARTS) {
    if (!parts.includes(part)) continue;
    const outcome: ProjectCopyPartOutcome = stopped
      ? { type: 'skipped' }
      : 'type' in locales
        ? locales
        : await copy[part](source, target, locales);
    stopped ||= outcome.type === 'failed';
    result.push({ part, outcome });
  }
  return result;
}

function failed(reason: ProjectCopyFailure): Failed {
  return { type: 'failed', reason };
}

async function copyLocales(source: ProjectCopySource, target: AdminWriter): Promise<CopyLocales | Failed> {
  const [from, to] = await Promise.all([localesOf(source), localesOf(target)]);
  if (!from || !to) return failed('failure');
  const left = from.filter((locale) => !to.includes(locale));
  return left.length === from.length ? failed('languages') : { locales: to, left };
}

/** The locales a project offers, the default first, or null when they could not be read. */
async function localesOf(writer: Pick<ProjectCopySource, 'getProjectSettings'>): Promise<Array<string> | null> {
  const read = await writer.getProjectSettings();
  if (read.type !== 'success') return null;
  const { locales, default_locale } = read.project;
  const { value } = effectiveProjectLocales(
    { locales, defaultLocale: default_locale },
    supportedLocaleCodes(),
    getFallbackDefaultLocale()
  );
  return [value.defaultLocale, ...value.locales.filter((locale) => locale !== value.defaultLocale)];
}

async function copyStructure(source: ProjectCopySource, target: AdminWriter, { locales }: CopyLocales) {
  return importRows(target, locales, await readStoredRows(STRUCTURE_FORMAT, source, locales), 0);
}

async function copyQuestions(
  source: ProjectCopySource,
  target: AdminWriter,
  { locales }: CopyLocales
): Promise<ProjectCopyPartOutcome> {
  const [read, scope] = await Promise.all([
    questionReader(source, locales)({ options: [] }),
    target.listScopeExternalIds()
  ]);
  if (scope.type !== 'success') return failed('failure');
  if (read.type !== 'success') return importRows(target, locales, read, 0);
  let references = 0;
  const known = {
    elections: externalIdLookup(scope.elections),
    constituencies: externalIdLookup(scope.constituencies)
  };
  for (const items of Object.values(read.document).filter(Array.isArray))
    for (const item of items as Array<Record<string, unknown>>)
      for (const [key, ids] of Object.entries(known)) {
        const named = item[key];
        if (!Array.isArray(named)) continue;
        const kept = named.filter((id) => Object.hasOwn(ids, id));
        references += named.length - kept.length;
        if (kept.length > 0) item[key] = kept;
        else delete item[key];
      }
  return importRows(target, locales, read, references);
}

async function copyOrganizations(source: ProjectCopySource, target: AdminWriter, { locales }: CopyLocales) {
  const read = await readStoredRows(ORGANIZATION_FORMAT, source, locales, {
    virtual: ENTITY_PLANNER_KEYS,
    complete: () => ({ type: 'success' })
  });
  return importRows(target, locales, read, 0);
}

/** Import the rows read from the source into the target. */
async function importRows(
  target: AdminWriter,
  locales: Array<string>,
  read: StoredRead,
  references: number
): Promise<ProjectCopyPartOutcome> {
  if (read.type !== 'success') return failed(read.type === 'refusedRows' ? 'unfit' : 'failure');
  const { format, version } = PROJECT_FORMAT;
  const document: Record<string, unknown> = { ...read.document, format, version };
  let outcome = await importProject(target, document, { locales });
  let drafts = 0;
  while (outcome.type === 'invalid') {
    const made = unpublishUnready(document, outcome.issues);
    if (made === 0) break;
    drafts += made;
    outcome = await importProject(target, document, { locales });
  }
  if (outcome.type === 'imported' || outcome.type === 'unchanged')
    return {
      type: outcome.type === 'imported' ? 'copied' : 'unchanged',
      drafts,
      images: read.imageCount,
      locales: [...(read.stored.unservedLocales ?? [])],
      references
    };
  return failed(failureOf(outcome));
}

/**
 * Make drafts of the items that cannot be published in the target, when the issues are about nothing else. A category's readiness depends on its questions', so making a question a draft can leave its category unready in turn.
 * @returns How many items became drafts; none when another issue remains.
 */
function unpublishUnready(document: Record<string, unknown>, issues: ReadonlyArray<ImportIssue>): number {
  if (issues.some(({ code }) => code !== 'not_ready')) return 0;
  let made = 0;
  for (const { path } of issues) {
    const [collection, index] = path;
    const items = document[String(collection)] as Array<Record<string, unknown>> | undefined;
    const item = items?.[Number(index)];
    if (!item || item.draft !== false) continue;
    item.draft = true;
    made += 1;
  }
  return made;
}

function failureOf(outcome: Exclude<ProjectImportOutcome, { type: 'imported' | 'unchanged' }>): ProjectCopyFailure {
  switch (outcome.type) {
    case 'unconfirmed':
      return 'answered';
    case 'failure':
      return 'failure';
    case 'refused':
      return outcome.reason === 'changed' || outcome.reason === 'forbidden' ? outcome.reason : 'unfit';
    case 'invalid':
      return outcome.issues.some(({ code }) => code === 'refused_answers') ? 'answered' : 'unfit';
    case 'refusedRows':
      return 'unfit';
  }
}

async function copySettings(source: ProjectCopySource, target: AdminWriter): Promise<ProjectCopyPartOutcome> {
  const [from, to, sourceIds, targetIds] = await Promise.all([
    source.getStoredSettings(),
    target.getStoredSettings(),
    rowIds(source),
    rowIds(target)
  ]);
  if (from.type !== 'success' || to.type !== 'success' || !sourceIds || !targetIds) return failed('failure');
  const stored = isPlainObject(to.settings) ? to.settings : {};
  const targetIdOf = new Map(targetIds.map(([key, id]) => [key, id]));
  const counterparts = new Map(sourceIds.map(([key, id]) => [id, targetIdOf.get(key)]));
  let references = 0;

  /** The value with the ids of the target's rows; a member or a list item that needs a row the target does not have is left out. */
  function translated(value: unknown): unknown {
    if (typeof value === 'string') {
      if (!counterparts.has(value)) return value;
      const id = counterparts.get(value);
      if (id !== undefined) return id;
      references += 1;
      return MISSING;
    }
    if (Array.isArray(value)) return value.map(translatedItem).filter((item) => item !== MISSING);
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, member]) => [key, translated(member)])
        .filter(([, member]) => member !== MISSING)
    );
  }
  /** A list item that is an object means nothing without the row it names. */
  function translatedItem(item: unknown): unknown {
    const result = translated(item);
    return isPlainObject(item) && isPlainObject(result) && Object.keys(result).length < Object.keys(item).length
      ? MISSING
      : result;
  }

  const expected: Array<StoredMember> = [];
  const changes: Array<StoredMember> = [];
  for (const [key, value] of Object.entries(isPlainObject(from.settings) ? from.settings : {})) {
    if (OWN_SETTINGS.includes(key)) continue;
    const next = translated(value);
    if (JSON.stringify(next) === JSON.stringify(stored[key])) continue;
    const path = [key];
    expected.push(stored[key] === undefined ? { path } : { path, value: stored[key] });
    changes.push({ path, value: next });
  }
  const left = { drafts: 0, images: 0, locales: [], references };
  if (changes.length === 0) return { type: 'unchanged', ...left };
  const outcome = await target.saveAppSettings(expected, changes);
  return outcome.type === 'saved' ? { type: 'copied', ...left } : failed(saveFailureOf(outcome));
}

/** Every row that a setting can name, as its external id under its kind and its id. A row without an external id has no counterpart. */
async function rowIds(
  writer: Pick<ProjectCopySource, 'listCollectionRows' | 'listQuestionInterchangeRows'>
): Promise<Array<[string, string]> | null> {
  const [groups, elections, questions] = await Promise.all([
    writer.listCollectionRows('constituency_groups', []),
    writer.listCollectionRows('elections', []),
    writer.listQuestionInterchangeRows()
  ]);
  if (groups.type !== 'success' || elections.type !== 'success' || questions.type !== 'success') return null;
  return Object.entries({ group: groups.rows, election: elections.rows, question: questions.questions }).flatMap(
    ([kind, rows]) => rows.map(({ id, external_id }): [string, string] => [`${kind}:${external_id ?? id}`, id])
  );
}

async function copyTexts(
  source: ProjectCopySource,
  target: AdminWriter,
  { locales, left }: CopyLocales
): Promise<ProjectCopyPartOutcome> {
  const [from, to] = await Promise.all([source.getStoredCustomization(), target.getStoredCustomization()]);
  if (from.type !== 'success' || to.type !== 'success') return failed('failure');
  const stored = storedTextsOf(to.customization);
  const expected: TextOverrides = {};
  const changes: TextOverrides = {};
  const omitted = new Set<string>();
  for (const [key, texts] of Object.entries(storedTextsOf(from.customization)))
    for (const [locale, text] of Object.entries(texts)) {
      const before = stored[key]?.[locale] ?? null;
      if (left.includes(locale)) omitted.add(locale);
      if (!locales.includes(locale) || text === before) continue;
      (expected[key] ??= {})[locale] = before;
      (changes[key] ??= {})[locale] = text;
    }
  const report = { drafts: 0, images: 0, locales: [...omitted], references: 0 };
  if (Object.keys(changes).length === 0) return { type: 'unchanged', ...report };
  const outcome = await target.saveTextOverrides(expected, changes);
  return outcome.type === 'saved' ? { type: 'copied', ...report } : failed(saveFailureOf(outcome));
}

function saveFailureOf({ type }: Exclude<SaveSettingsOutcome, { type: 'saved' }>): ProjectCopyFailure {
  if (type === 'changed' || type === 'forbidden' || type === 'failure') return type;
  return 'unfit';
}
