import {
  collectionsOf,
  entriesOf,
  IMPORT_MAX_ITEMS,
  interchangeJsonSchema,
  parseImportJson,
  PROJECT_FORMAT
} from '@openvaa/app-shared';
import { ENTITY_EXPORT_OPTIONS } from '#lib/admin/entities/entityTransfer.ts';
import { PROJECT_TRANSFER } from '#lib/admin/project/projectTransfer.ts';
import { answeredQuestionsOf } from './answeredQuestions';
import { projectReader } from './projectReader';
import { writePlan } from './transferPages';
import type { AnyImportPatch, JsonSchema } from '@openvaa/app-shared';
import type { FieldChange } from '#lib/admin/collections/import/fieldChanges.ts';
import type {
  ImportCommit,
  ImportIssue,
  ImportNotice,
  ImportOutcome,
  ImportPlan,
  RefusedRow
} from '#lib/admin/collections/import/importPlan.type.ts';
import type { EntityImportResult, ImportEntitiesOutcome } from '#lib/api/adminWriter.ts';
import type { TRANSFER_COMMANDS } from '#lib/commands/admin/transfers.ts';
import type { CommandPayload } from '#lib/commands/index.ts';
import type { AnsweredQuestionChange } from './answeredQuestions';
import type { ProjectReadWriter } from './projectReader';

/**
 * The export and import of a project's content for server code of any kind: a writer names the project, and no page or request is needed. The Admin App's Project file page makes and takes the same file.
 */

/** What an export of a project holds. `locales`: the project's locales, the default first. */
export type ProjectExportOptions = {
  locales: ReadonlyArray<string>;
  /** @defaultValue true */
  answers?: boolean;
  /** The addresses of accounts and open invitations, which are personal data. @defaultValue false */
  addresses?: boolean;
};

/**
 * The outcome of an export.
 * - `exported`: the document, which is the content of a project file, how many images it leaves out, the locales of stored text it leaves out because the project does not serve them, how many nominations it leaves out because they ask for a parent the project does not have, and how many answers because their question is a draft or has no external id.
 * - `refusedRows`: rows that the format cannot carry.
 */
export type ProjectExportOutcome =
  | {
      type: 'exported';
      document: Record<string, unknown>;
      imageCount: number;
      unservedLocales: Array<string>;
      pendingParents: number;
      answersOmitted: number;
    }
  | { type: 'refusedRows'; items: Array<RefusedRow> }
  | { type: 'failure' };

/** How a project file is imported. `locales`: the project's locales, the default first. */
export type ProjectImportOptions = {
  locales: ReadonlyArray<string>;
  /** Whether a change of what stored answers mean, or a new wording of an answered question, is made without asking. @defaultValue false */
  confirmed?: boolean;
  /** Whether the stored links that the file's lists leave out are removed. @defaultValue false */
  removeLinks?: boolean;
};

/** Something an import left out or did besides what the file says: a notice of the file as a whole, or one of a row, which `kind` and `external_id` name. */
export type ProjectImportNotice = ImportNotice & { kind?: string; external_id?: string };

/** What an import that is planned without an error left out. `leftOutLinks`: how many stored links the file's lists leave out, whether they are kept or removed. */
export type ProjectImportReport = { notices: Array<ProjectImportNotice>; leftOutLinks: number };

/**
 * The outcome of an import, which writes everything or nothing.
 * - `imported`: what was written. The registration codes are told here alone.
 * - `unchanged`: nothing would be written; `notices` says what was left out.
 * - `invalid`: what the file says that cannot be imported, each with its path in the file.
 * - `unconfirmed`: the answered questions that the file rewords or whose answers would mean something else, and the categories of such questions whose type it changes.
 * - `refused`: why the database did not write it.
 * - `refusedRows`: stored rows that the format cannot carry, so that no import can be planned against them.
 */
export type ProjectImportOutcome =
  | ({ type: 'imported' } & EntityImportResult & ProjectImportReport)
  | ({ type: 'unchanged' } & ProjectImportReport)
  | { type: 'invalid'; issues: Array<ImportIssue> }
  | { type: 'unconfirmed'; questions: Array<string> }
  | { type: 'refused'; reason: Exclude<ImportEntitiesOutcome['type'], 'imported' | 'failure'> }
  | { type: 'refusedRows'; items: Array<RefusedRow> }
  | { type: 'failure' };

/** What an import would do with one row: `changes` are the values it would change or, for a new row, set. */
export type ProjectImportPreviewRow = {
  kind: string;
  external_id: string;
  outcome: Exclude<ImportOutcome, 'error'>;
  changes: Array<FieldChange>;
};

/**
 * The outcome of a preview of an import, which writes nothing.
 * - `preview`: every row with what would become of it, and the answered questions whose meaning the file changes otherwise than by a new wording, which only a person may confirm. A category of answered questions whose type changes is named among them. `answeredQuestions` has the warnings of those questions and of every answered question that the file rewords; {@link importProject} asks for `confirmed` for them all. `command` is the payload of the Command `commitImport` that makes the import, or null when it would change nothing. It confirms the new wordings, so whoever sends it has shown their warnings.
 * - The rest as in {@link ProjectImportOutcome}.
 */
export type ProjectImportPreviewOutcome =
  | ({
      type: 'preview';
      rows: Array<ProjectImportPreviewRow>;
      personOnlyQuestions: Array<string>;
      answeredQuestions: Array<AnsweredQuestionChange>;
      command: CommandPayload<(typeof TRANSFER_COMMANDS)['commitImport']> | null;
    } & ProjectImportReport)
  | Extract<ProjectImportOutcome, { type: 'invalid' | 'refusedRows' | 'failure' }>;

/** The writer's methods that the export and the import of a project use. */
type ProjectWriter = ProjectReadWriter & {
  importProject: (commit: ImportCommit) => Promise<ImportEntitiesOutcome>;
};

/** The JSON Schema of the document {@link exportProject} answers and {@link importProject} takes. */
export function projectContentSchema(): JsonSchema {
  return interchangeJsonSchema(PROJECT_FORMAT);
}

/**
 * Export the electoral structure, the questions and the entities of the writer's project as one document.
 * @param writer - The admin's writer, whose project is exported.
 * @param options - See {@link ProjectExportOptions}.
 */
export async function exportProject(
  writer: ProjectReadWriter,
  { locales, answers = true, addresses = false }: ProjectExportOptions
): Promise<ProjectExportOutcome> {
  const read = await projectReader(
    writer,
    locales
  )({
    options: [
      ...(answers ? [ENTITY_EXPORT_OPTIONS.answers] : []),
      ...(addresses ? [ENTITY_EXPORT_OPTIONS.addresses] : [])
    ]
  });
  if (read.type !== 'success') return read;
  return {
    type: 'exported',
    document: read.document,
    imageCount: read.imageCount,
    unservedLocales: [...(read.stored.unservedLocales ?? [])],
    pendingParents: read.pendingParents ?? 0,
    answersOmitted: read.answersOmitted ?? 0
  };
}

/**
 * Import a project file's content into the writer's project in one transaction. A document may hold any of the collections, and nothing is deleted and no mail is sent.
 * @param writer - The admin's writer, whose project is written.
 * @param document - The file's parsed JSON.
 * @param options - See {@link ProjectImportOptions}.
 */
export async function importProject(
  writer: ProjectWriter,
  document: unknown,
  { locales, confirmed = false, removeLinks = false }: ProjectImportOptions
): Promise<ProjectImportOutcome> {
  const planned = await planProjectImport(writer, document, { locales, removeLinks });
  if (planned.type !== 'planned') return planned;
  const { plan, read } = planned;
  const report = reportOf(plan);
  if (!plan.commit) return { type: 'unchanged', ...report };
  if (!confirmed && plan.confirmSet.length > 0) return { type: 'unconfirmed', questions: [...plan.confirmSet] };
  const outcome = await writePlan(PROJECT_TRANSFER, plan.commit, read, locales, (commit) =>
    writer.importProject(commit)
  );
  if (outcome.type === 'imported') return { ...outcome, ...report };
  return outcome.type === 'failure' ? outcome : { type: 'refused', reason: outcome.type };
}

/**
 * Say what an import of a project file's content into the writer's project would do, without writing anything. The project is read and the file checked as {@link importProject} does both, so an import made next does the same, unless the project has changed in between.
 * @param writer - The admin's writer, whose project is read.
 * @param document - The file's parsed JSON.
 * @param options - `locales` and `removeLinks` as in {@link ProjectImportOptions}.
 */
export async function previewProjectImport(
  writer: ProjectReadWriter,
  document: unknown,
  { locales, removeLinks = false }: Omit<ProjectImportOptions, 'confirmed'>
): Promise<ProjectImportPreviewOutcome> {
  const planned = await planProjectImport(writer, document, { locales, removeLinks });
  if (planned.type !== 'planned') return planned;
  const { plan, patch } = planned;
  const answeredQuestions = answeredQuestionsOf(plan.rows);
  return {
    type: 'preview',
    rows: plan.rows.map(({ kind, externalId, outcome, changes }) => ({
      kind,
      external_id: externalId,
      outcome: outcome as ProjectImportPreviewRow['outcome'],
      changes
    })),
    personOnlyQuestions: answeredQuestions.filter((q) => q.personOnly).map((q) => q.external_id),
    answeredQuestions,
    command: plan.commit && {
      transfer: 'project',
      patch: { ...patch },
      versions: [...plan.commit.versions],
      confirmed: answeredQuestions.filter((q) => !q.personOnly).map((q) => q.external_id),
      ...(removeLinks && { removeLinks })
    },
    ...reportOf(plan)
  };
}

/**
 * Read a document and the project, and plan the import of one into the other.
 * @returns The plan with what it was made against, or why there is none: a row that cannot be imported among the reasons.
 */
async function planProjectImport(
  writer: ProjectReadWriter,
  document: unknown,
  { locales, removeLinks }: Required<Omit<ProjectImportOptions, 'confirmed'>>
) {
  const parsed = parseImportJson(PROJECT_FORMAT, document, { locales });
  if (!parsed.success || parsed.issues.length > 0) return { type: 'invalid' as const, issues: [...parsed.issues] };
  const patch: AnyImportPatch = parsed.patch;
  const count = collectionsOf(PROJECT_FORMAT).reduce((sum, [name]) => sum + entriesOf(patch, name).length, 0);
  if (count > IMPORT_MAX_ITEMS)
    return {
      type: 'invalid' as const,
      issues: [{ code: 'out_of_range', path: [], params: { maximum: IMPORT_MAX_ITEMS } } as ImportIssue]
    };

  const read = await projectReader(writer, locales)({ patch });
  if (read.type !== 'success') return read;
  const plan = PROJECT_TRANSFER.plan({
    patch,
    checked: { stored: read.stored },
    locales,
    defaultLocale: locales[0],
    removeLinks
  });
  const issues = plan.rows.flatMap((row) => row.issues);
  if (issues.length > 0) return { type: 'invalid' as const, issues };
  return { type: 'planned' as const, plan, read, patch };
}

/** What a plan leaves out. */
function reportOf({ rows, fileNotices, leftOutLinks }: ImportPlan): ProjectImportReport {
  return {
    notices: [
      ...fileNotices,
      ...rows.flatMap(({ kind, externalId, notices }) =>
        notices.map((notice) => ({ ...notice, kind, external_id: externalId }))
      )
    ],
    leftOutLinks
  };
}
