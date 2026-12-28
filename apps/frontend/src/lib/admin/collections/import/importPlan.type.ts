import type { ImportSource, InterchangeIssue, LocalizedString } from '@openvaa/app-shared';
import type { FieldChange } from './fieldChanges';
import type { ImportItem } from './importValues';

/**
 * What an import's planner reads and answers, whatever the collections: the stored rows, one outcome per row of the file, the notices, the confirmation set and the commit with its row versions. The browser's preview, the server's check and commit and the dialog's components share these types; a collection's own rules add codes, counts and what a row that needs confirmation says.
 */

/** A stored row in its interchange form with its version, the string exactly as PostgREST delivered it, never passed through `Date`, so the commit can compare it in SQL. */
export type ImportStoredItem = { item: ImportItem; updated_at: string; records?: StoredRecords };

/** For each list of records an item holds, the row each of its records is stored as, in the list's order. */
export type StoredRecords = Readonly<Record<string, ReadonlyArray<StoredRecord>>>;

/** A record's own row, with its version. `requestsParent`: a nomination that asks for a parent the project does not have. */
export type StoredRecord = { id: string; updated_at: string; requestsParent?: boolean };

/**
 * The stored rows an import is planned against, read in one go.
 * - `items`: every stored row of each of the format's collections, by collection name.
 * - `references`: for each other collection the format refers to, the uuid of each of its rows by external id.
 * - `unservedLocales`: the locales of stored text the items leave out because the project does not serve them.
 * - `context`: what the collections' own rules read besides the rows.
 */
export type ImportStoredRows = {
  items: Readonly<Record<string, ReadonlyArray<ImportStoredItem>>>;
  references: Readonly<Record<string, Readonly<Record<string, string>>>>;
  unservedLocales?: ReadonlyArray<string>;
  context?: object;
};

/**
 * One reason a row cannot be imported: an interchange issue, or one a collection's own rules add. `path` is the JSON path of the value (`[collection, position, …keys]`) or of the item alone when the offending value is stored; `row` and `column` locate it in a table file.
 */
export type ImportIssue =
  | InterchangeIssue
  | {
      code: string;
      path: ReadonlyArray<string | number>;
      row?: number;
      column?: string;
      params?: Record<string, unknown>;
    };

/**
 * The notice codes of every import. Notices never block a commit.
 * - `emptyOverStored`: an empty cell over a non-empty stored value that the clear token could remove.
 * - `unservedLocales`: the file has text in locales the project does not serve (file-level).
 * - `storedUnservedLocales`: stored text in locales the project does not serve, left out of the preview and kept by the commit (file-level).
 * - `digitsId`: a new external id of digits only differs from a stored one only by leading zeros.
 * - `decimalComma`, `scientificId`: a spreadsheet rewrote a number or an external id.
 * - `clearOnEmptyStored`: the clear token on a value that is already empty.
 * - `linksKept`, `linksRemoved`: stored links that the file's list leaves out, by what the admin chose for them.
 * - `skippedSheets`: a workbook has sheets the format does not know, which are left out (file-level).
 */
export const SHARED_NOTICE_CODES = [
  'emptyOverStored',
  'unservedLocales',
  'storedUnservedLocales',
  'digitsId',
  'decimalComma',
  'scientificId',
  'clearOnEmptyStored',
  'linksKept',
  'linksRemoved',
  'skippedSheets'
] as const;

/** A notice code of every import. */
export type SharedNoticeCode = (typeof SHARED_NOTICE_CODES)[number];

/** One notice, with the values its message needs and, in a table file, the column it concerns. */
export type ImportNotice = {
  code: string;
  params: Record<string, unknown>;
  column?: string;
};

/** What the import does with a row. */
export type ImportOutcome = 'create' | 'update' | 'unchanged' | 'error';

/**
 * One row of a plan.
 * - `kind`, `externalId`: what the row is; the kind of its collection, or one a collection's rules add for a row the import creates by itself.
 * - `source`: where it came from in the file; absent for a row the import creates by itself.
 * - `outcome`: exactly one of error, create, update or unchanged.
 * - `changes`: the field-level changes; for a create, every value it sets.
 * - `issues`: why it cannot be imported, non-empty exactly when the outcome is `error`.
 * - `notices`: what the admin should know about it.
 * - `confirm`: for an update the admin has to confirm, what it is about, which the collection's row details show.
 * - `reference`: the external id of a row it belongs to after the import, such as a question's category.
 * - `names`: the name in the file and the stored name, for the row's title.
 */
export type ImportPlanRow = {
  kind: string;
  externalId: string;
  source?: ImportSource;
  outcome: ImportOutcome;
  changes: Array<FieldChange>;
  issues: Array<ImportIssue>;
  notices: Array<ImportNotice>;
  confirm?: unknown;
  reference?: string;
  names: { file?: LocalizedString; stored?: LocalizedString };
};

/** The version a commit expects of one row it touches. */
export type ImportRowVersion = CollectionRowVersion | NominationVersion;

/** The version of a collection's row: the stored `updated_at`, or `null` for an external id the commit creates, which must still be free. */
export type CollectionRowVersion = { kind: string; external_id: string; updated_at: string | null };

/** The version of a stored nomination, which has no external id and is known by its row's id. */
export type NominationVersion = { kind: 'nomination'; id: string; updated_at: string };

/** An item of a commit: a whole item for a create, `external_id` and the changed values for an update, `null` for a cleared value. */
export type ImportCommitItem = { external_id: string } & Record<string, unknown>;

/**
 * What a commit writes: the `bulk_import` items by collection, in document order, with references as `{ external_id }` and never a project, a row id, an image or a version; the version of every row it touches; and the external ids of the confirmed rows whose change alters what stored values mean, which the database refuses otherwise.
 */
export type ImportCommit = {
  items: Record<string, Array<ImportCommitItem>>;
  versions: Array<ImportRowVersion>;
  confirmed: Array<string>;
};

/** The counts of the preview's summary band; `update` includes the rows needing confirmation, `notices` counts every notice line, `errors` counts rows. A collection may count more. */
export type ImportSummaryCounts = {
  create: number;
  update: number;
  confirm: number;
  unchanged: number;
  errors: number;
  notices: number;
};

/**
 * The plan of an import.
 * - `rows`: the rows the import creates by itself first, then the file's in document order.
 * - `fileNotices`: notices about the file as a whole.
 * - `absentCount`: the stored rows the file does not name, which the import leaves alone.
 * - `leftOutLinks`: how many stored links the file's lists leave out, whether they are kept or removed.
 * - `confirmSet`: the external ids of the rows needing confirmation.
 * - `commit`: what to write, or `null` when a row has an error or nothing would change.
 */
export type ImportPlan = {
  rows: Array<ImportPlanRow>;
  fileNotices: Array<ImportNotice>;
  absentCount: number;
  leftOutLinks: number;
  summary: ImportSummaryCounts;
  confirmSet: Array<string>;
  commit: ImportCommit | null;
};

/** A stored row the interchange format cannot carry, named by its kind, its row id and the issue's code. */
export type RefusedRow = { kind: string; id: string; code: string };

/**
 * The reply of an export: the interchange document, how many rows carry an image it leaves out, the locales of stored text it leaves out because the project does not serve them, and the project's name (null when it cannot be read).
 */
export type ExportedReply = {
  type: 'exported';
  document: object;
  imageCount: number;
  unservedLocales: Array<string>;
  projectName: string | null;
  /** How many nominations the file leaves out because they ask for a parent the project does not have. */
  pendingParents?: number;
  /** How many answers the file leaves out because their question is a draft or has no external id. */
  answersOmitted?: number;
};

/** The reply of a check: the stored rows the browser plans against. */
export type CheckedReply = { type: 'checked'; stored: ImportStoredRows };

/** A registration code an import made, with whom it is for. It can be read nowhere else. */
export type ImportedCode = { type: string; external_id: string; code: string };

/** The reply of a commit: the rows created and updated, and for entities the nominations written, the addresses invited and the registration codes made. */
export type ImportedReply = {
  type: 'imported';
  created: number;
  updated: number;
  nominations?: number;
  invited?: number;
  codes?: Array<ImportedCode>;
  /** The project's name, answered with codes, whose file it names. */
  projectName?: string | null;
};
