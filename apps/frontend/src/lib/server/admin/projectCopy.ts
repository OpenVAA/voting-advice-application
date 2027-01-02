import {
  defineInterchangeFormat,
  discardedSettingsPaths,
  ENTITY_FORMAT,
  isPlainObject,
  ORGANIZATION_COLLECTION,
  PROJECT_FORMAT,
  setPath,
  StoredSettingsSchema,
  STRUCTURE_FORMAT,
  supportedLocaleCodes
} from '@openvaa/app-shared';
import { ENTITY_PLANNER_KEYS } from '#lib/admin/entities/import/entityRules.ts';
import { storedTextsOf } from '#lib/admin/texts/storedTexts.ts';
import { defaultLocaleFirst } from '#lib/i18n/projectLocales.ts';
import { externalIdLookup } from './collectionImport';
import { importProject } from './projectContent';
import { questionReader } from './questionReader';
import { storedLocalesOf } from './storedLocales';
import { readStoredRows } from './storedRows';
import type { ImportIssue, RefusedRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { AdminWriter, ProjectSettings, SaveAppSettingsOutcome, TextOverrides } from '#lib/api/adminWriter.ts';
import type { ProjectImportOutcome } from './projectContent';
import type { QuestionReadWriter } from './questionReader';
import type { StoredRead } from './storedRows';

/**
 * The copy of a project's set-up into another project, for server code of any kind. Each part is written on its own and as a whole, under the caller's own permissions in both projects. Rows are matched by external id and nothing is deleted, so a copy can be made again: it then changes only what differs from the source.
 *
 * Of the entities only the organizations can be copied, as they are in themselves and without the test ones: candidates, nominations, answers, invitations and accounts are never copied. Neither are images, the branding, and the settings and texts that belong to the source alone ({@link OWN_SETTINGS}).
 */

/** What can be copied, in the order it is: the questions name the elections, the settings name both, and the settings decide whether the organizations count against the contestant limit. */
export const PROJECT_COPY_PARTS = ['structure', 'questions', 'settings', 'organizations', 'texts'] as const;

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
 * - `contestant-limit`: the target would have more contestants than it may.
 * - `languages`: the projects have no language in common.
 * - `unfit`: the source holds something that the target cannot take.
 */
export type ProjectCopyFailure =
  'answered' | 'changed' | 'contestant-limit' | 'forbidden' | 'languages' | 'unfit' | 'failure';

/**
 * The outcome of one part.
 * - `copied`, `unchanged`: `drafts`, how many published categories and questions arrived as drafts, either because they lack something a published one needs in the target, such as a name in each of its languages, or because the target has none of the elections or none of the constituencies they are limited to and they would otherwise be asked in all of them, `imageCount`, how many images were left out, `unservedLocales`, the languages of the source that the target does not offer and whose texts were left out, and `references`, how many references were left out because the target does not have the election, constituency or question they name.
 * - `failed`: why, with nothing of the part written. An `unfit` part tells what stopped it: `items`, the stored rows that the format cannot carry, and `issues`, what the target cannot take, each with its path in the copied document. Both are empty when the database refused without naming a row.
 * - `skipped`: not tried, because a part before it failed.
 */
export type ProjectCopyPartOutcome =
  | {
      type: 'copied' | 'unchanged';
      drafts: number;
      imageCount: number;
      unservedLocales: Array<string>;
      references: number;
    }
  | { type: 'failed'; reason: Exclude<ProjectCopyFailure, 'unfit'> }
  | { type: 'failed'; reason: 'unfit'; items: Array<RefusedRow>; issues: Array<ImportIssue> }
  | { type: 'skipped' };

/** What became of each part, in the order of {@link PROJECT_COPY_PARTS}. */
export type ProjectCopyResult = Array<{ part: ProjectCopyPart; outcome: ProjectCopyPartOutcome }>;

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

/** What a copy reads of the source's rows, by part. */
export const SOURCE_READS = {
  structure: (source, locales) => readStoredRows(STRUCTURE_FORMAT, source, locales),
  questions: (source, locales) => questionReader(source, locales)({ options: [] }),
  organizations: (source, locales) =>
    readStoredRows(ORGANIZATION_FORMAT, source, locales, {
      virtual: ENTITY_PLANNER_KEYS,
      omitTest: true,
      complete: () => ({ type: 'success' })
    })
} satisfies Partial<
  Record<
    ProjectCopyPart,
    (
      source: QuestionReadWriter & Pick<AdminWriter, 'listCollectionRows'>,
      locales: ReadonlyArray<string>
    ) => Promise<StoredRead>
  >
>;

/** The entity format with the organizations alone, so that no other entity is read or can stop the copy. */
const ORGANIZATION_FORMAT = defineInterchangeFormat({
  format: ENTITY_FORMAT.format,
  version: ENTITY_FORMAT.version,
  collections: { organizations: ORGANIZATION_COLLECTION }
});

type Failed = Extract<ProjectCopyPartOutcome, { type: 'failed' }>;

/** The languages of a copy: those of the target, its default first, and those of the source that the target does not offer. */
type CopyLocales = { locales: Array<string>; unserved: Array<string> };

function failed(reason: Exclude<ProjectCopyFailure, 'unfit'>): Failed {
  return { type: 'failed', reason };
}

function unfit({ items = [], issues = [] }: { items?: Array<RefusedRow>; issues?: Array<ImportIssue> } = {}): Failed {
  return { type: 'failed', reason: 'unfit', items, issues };
}

async function copyLocales(source: ProjectCopySource, target: AdminWriter): Promise<CopyLocales | Failed> {
  const [from, to] = await Promise.all([localesOf(source), localesOf(target)]);
  if (!from || !to) return failed('failure');
  const unserved = from.filter((locale) => !to.includes(locale));
  return unserved.length === from.length ? failed('languages') : { locales: to, unserved };
}

/** The locales a project offers, the default first, or null when they could not be read. */
async function localesOf(writer: Pick<ProjectCopySource, 'getProjectSettings'>): Promise<Array<string> | null> {
  const read = await writer.getProjectSettings();
  return read.type === 'success' ? defaultLocaleFirst(storedLocalesOf(read.project)) : null;
}

async function copyStructure(source: ProjectCopySource, target: AdminWriter, { locales }: CopyLocales) {
  return importRows(target, locales, await SOURCE_READS.structure(source, locales));
}

async function copyQuestions(
  source: ProjectCopySource,
  target: AdminWriter,
  { locales }: CopyLocales
): Promise<ProjectCopyPartOutcome> {
  const [read, scope, stored] = await Promise.all([
    SOURCE_READS.questions(source, locales),
    target.listScopeExternalIds(),
    target.listQuestionInterchangeRows()
  ]);
  if (scope.type !== 'success' || stored.type !== 'success') return failed('failure');
  if (read.type !== 'success') return importRows(target, locales, read);
  let references = 0;
  let drafts = 0;
  const known = {
    elections: externalIdLookup(scope.elections),
    constituencies: externalIdLookup(scope.constituencies)
  };
  for (const [collection, rows] of Object.entries({
    question_categories: stored.categories,
    questions: stored.questions
  })) {
    const present = externalIdLookup(rows);
    for (const item of read.document[collection] as Array<Record<string, unknown>>) {
      let widened = false;
      for (const [key, ids] of Object.entries(known)) {
        const named = item[key];
        if (!Array.isArray(named)) continue;
        const kept = named.filter((id) => Object.hasOwn(ids, id));
        references += named.length - kept.length;
        widened ||= named.length > 0 && kept.length === 0;
        if (kept.length > 0) item[key] = kept;
        else delete item[key];
      }
      if (!widened || item.draft !== false || Object.hasOwn(present, String(item.external_id))) continue;
      item.draft = true;
      drafts += 1;
    }
  }
  return importRows(target, locales, read, { references, drafts });
}

async function copyOrganizations(source: ProjectCopySource, target: AdminWriter, { locales }: CopyLocales) {
  return importRows(target, locales, await SOURCE_READS.organizations(source, locales));
}

/** Import the rows read from the source into the target. `references` and `drafts` count what was left out of them and made a draft already. */
async function importRows(
  target: AdminWriter,
  locales: Array<string>,
  read: StoredRead,
  { references, drafts } = { references: 0, drafts: 0 }
): Promise<ProjectCopyPartOutcome> {
  if (read.type !== 'success') return read.type === 'refusedRows' ? unfit(read) : failed('failure');
  const { format, version } = PROJECT_FORMAT;
  const document: Record<string, unknown> = { ...read.document, format, version };
  let outcome = await importProject(target, document, { locales });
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
      imageCount: read.imageCount,
      unservedLocales: [...(read.stored.unservedLocales ?? [])],
      references
    };
  return failureOf(outcome);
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

function failureOf(outcome: Exclude<ProjectImportOutcome, { type: 'imported' | 'unchanged' }>): Failed {
  switch (outcome.type) {
    case 'unconfirmed':
      return failed('answered');
    case 'failure':
      return failed('failure');
    case 'refused':
      switch (outcome.reason) {
        case 'changed':
        case 'contestant-limit':
        case 'forbidden':
          return failed(outcome.reason);
        case 'answersInvalidated':
          return failed('answered');
        default:
          return unfit();
      }
    case 'invalid':
      return outcome.issues.some(({ code }) => code === 'refused_answers') ? failed('answered') : unfit(outcome);
    case 'refusedRows':
      return unfit(outcome);
  }
}

/**
 * Copy the settings that the source's app reads. A stored value that it ignores, one of a retired or invalid shape, is left out and the rest is copied: the database would refuse the whole write for it.
 */
async function copySettings(
  source: ProjectCopySource,
  target: AdminWriter,
  { locales, unserved }: CopyLocales
): Promise<ProjectCopyPartOutcome> {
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
  const omitted = new Set<string>();
  let references = 0;

  /** The value with its localized texts in the languages of the target alone; a text in none of them is left out. */
  function servedTexts(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(servedTexts).filter((item) => item !== MISSING);
    if (!isPlainObject(value)) return value;
    if (!isLocalizedText(value))
      return Object.fromEntries(
        Object.entries(value)
          .map(([key, member]) => [key, servedTexts(member)])
          .filter(([, member]) => member !== MISSING)
      );
    for (const locale of Object.keys(value)) if (unserved.includes(locale)) omitted.add(locale);
    const kept = Object.entries(value).filter(([locale]) => locales.includes(locale));
    return kept.length > 0 ? Object.fromEntries(kept) : MISSING;
  }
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
    // The texts first, so that a list item without one of its texts is not taken for one that names a missing row.
    const next = translated(servedTexts(readSetting(key, value)));
    if (next === MISSING || JSON.stringify(next) === JSON.stringify(stored[key])) continue;
    const path = [key];
    expected.push(stored[key] === undefined ? { path } : { path, value: stored[key] });
    changes.push({ path, value: next });
  }
  const report = { drafts: 0, imageCount: 0, unservedLocales: [...omitted], references };
  if (changes.length === 0) return { type: 'unchanged', ...report };
  const outcome = await target.saveAppSettings(expected, changes);
  return outcome.type === 'saved' ? { type: 'copied', ...report } : saveFailureOf(outcome);
}

/** The stored value of a top-level setting without the members that the app ignores; `MISSING` when it ignores the whole setting. */
function readSetting(key: string, value: unknown): unknown {
  const stored: Record<string, unknown> = { [key]: value };
  const parsed = StoredSettingsSchema.safeParse(stored);
  if (!parsed.success) return MISSING;
  return discardedSettingsPaths(stored, parsed.data).reduce(
    (kept, path) => setPath(kept, path.split('.'), MISSING),
    stored
  )[key];
}

/** The settings that are not copied: who may use the app now, the project's own contact and sender name, its consent to analytics, its notifications, survey and test conditions, and the downstream's own member. `headerStyle` is ignored by the app; a stored row can hold it. */
export const OWN_SETTINGS: ReadonlyArray<string> = [
  'access',
  'admin',
  'analytics',
  'ext',
  'headerStyle',
  'mail',
  'notifications',
  'survey',
  'testConditions'
];

/** A value that is left out: one that the source's app ignores, one that refers to a row the target does not have, or a text in none of its languages. */
const MISSING = Symbol('missing');

function isLocalizedText(value: Record<string, unknown>): boolean {
  const entries = Object.entries(value);
  const supported = supportedLocaleCodes();
  return entries.length > 0 && entries.every(([key, text]) => supported.includes(key) && typeof text === 'string');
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
  { locales, unserved }: CopyLocales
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
      if (unserved.includes(locale)) omitted.add(locale);
      if (!locales.includes(locale) || text === before) continue;
      (expected[key] ??= {})[locale] = before;
      (changes[key] ??= {})[locale] = text;
    }
  const report = { drafts: 0, imageCount: 0, unservedLocales: [...omitted], references: 0 };
  if (Object.keys(changes).length === 0) return { type: 'unchanged', ...report };
  const outcome = await target.saveTextOverrides(expected, changes);
  return outcome.type === 'saved' ? { type: 'copied', ...report } : saveFailureOf(outcome);
}

function saveFailureOf({ type }: Exclude<SaveAppSettingsOutcome, { type: 'saved' }>): Failed {
  return type === 'invalid' ? unfit() : failed(type);
}
