import type { AnyImportPatch, InterchangeFormat, LocalizedString } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { TranslationKey } from '#types/index.ts';
import type { FieldRef } from './fieldChanges';
import type { ImportMessageContext } from './importMessages';
import type { ImportIssue, ImportNotice, ImportPlan, ImportPlanRow } from './importPlan.type';

/**
 * What the import and export dialogs need to know of the collections they move: their format, the form actions that serve them, how an import of them is planned and the words that name them.
 */

/** The sentences that name the collections, by their place in the dialogs. */
export type TransferSentences = {
  exportTitle: TranslationKey;
  /** What the file holds; its parameters are the export dialog's `counts`. */
  exportScope: TranslationKey;
  importTitle: TranslationKey;
  importIntro: TranslationKey;
  checking: TranslationKey;
  checkFailed: TranslationKey;
  /** Takes `count`. */
  absent: TranslationKey;
  noChanges: TranslationKey;
  serverCheckPending: TranslationKey;
  reasonNothing: TranslationKey;
  /** Takes `count`. */
  stale: TranslationKey;
  refusedInvalid: TranslationKey;
  refusedForbidden: TranslationKey;
  /** Takes `count`. */
  created: TranslationKey;
  /** Takes `languages`. */
  storedUnservedLocales: TranslationKey;
  not_an_object: TranslationKey;
  unsupported_format: TranslationKey;
  unknown_kind: TranslationKey;
  /** Takes `kind`. */
  cell_not_allowed_for_kind: TranslationKey;
};

/** How a code of the collections' own rules is worded: its key, and the parameters its message takes. */
export type OwnMessage<TValue> = {
  key: TranslationKey;
  params?: (value: TValue, ctx: ImportMessageContext) => Record<string, unknown>;
};

/** The names of one kind of row. */
export type KindTexts = {
  /** The kind, as the row's meta line names it. */
  name: TranslationKey;
  /** The collection, as the place in a JSON file names it. */
  collection: TranslationKey;
  /** How many rows an export is refused for; takes `count`. */
  refused: TranslationKey;
};

/** The words of the dialogs. */
export type TransferTexts = {
  sentences: TransferSentences;
  /** The names of each kind of row, a kind that the plan adds included. */
  kinds: Readonly<Record<string, KindTexts>>;
  /**
   * The label of an item key, as the collection's editor labels it; `undefined` shows the key itself.
   * @param field - The item key.
   * @param kind - The row's kind.
   */
  fieldLabel: (field: string, kind: string) => TranslationKey | undefined;
  /**
   * The words of a stored value the change table shows by a name of its own, such as a status.
   * @param ref - Where the value is.
   * @param value - The value.
   */
  valueLabel?: (ref: FieldRef, value: unknown) => TranslationKey | undefined;
  /** The issue codes of the collections' own rules. */
  issues?: Readonly<Record<string, OwnMessage<ImportIssue>>>;
  /** The notice codes of the collections' own rules. */
  notices?: Readonly<Record<string, OwnMessage<ImportNotice>>>;
  /** The refusals of a commit by the collections' own rules, by the reply's type. */
  refusals?: Readonly<Record<string, TranslationKey>>;
  /** The counts the plan's summary adds, in the order they are shown, before the notices. */
  summary?: Readonly<Record<string, TranslationKey>>;
  /** The counts the reply of a commit adds, in the order they are shown; each takes `count`. */
  result?: Readonly<Record<string, TranslationKey>>;
  /** The nominations an export leaves out because they ask for a parent the project does not have; needed only where a file holds nominations. Takes `count`. */
  pendingParents?: TranslationKey;
  /** The registration codes a commit makes; needed only where an import can invite. */
  codes?: CodesTexts;
  /** The confirmation of changes to rows in use; needed only where a plan asks for one. The label takes `count`. */
  confirm?: { intro: TranslationKey; label: TranslationKey; hint: TranslationKey; reason: TranslationKey };
};

/** The words of the registration codes an import made. */
export type CodesTexts = {
  /** That the codes are gone once the dialog closes; takes `count`. */
  warning: TranslationKey;
  /** That the file of the codes could not be made. */
  failed: TranslationKey;
  download: TranslationKey;
};

/** What a plan is made from. `TChecked` is the data of the check action's reply. */
export type PlanImportInput<TChecked> = {
  patch: AnyImportPatch;
  checked: TChecked;
  /** The project's locales, default first. */
  locales: ReadonlyArray<string>;
  defaultLocale: string;
  /** Whether the links the file leaves out are removed. @defaultValue false */
  removeLinks?: boolean;
};

/** What the preview needs to show one row beyond the row itself. */
export type ImportRowDetailsProps = { row: ImportPlanRow };

/** A choice of what an export holds, posted by its key. `rows`: a kind of rows, of which at least one must be chosen; any other is something more about them. */
export type ExportOption = {
  key: string;
  label: TranslationKey;
  hint?: TranslationKey;
  rows?: boolean;
  initial: boolean;
};

/** A file format of an export and an import. */
export type TransferFileFormat = 'xlsx' | 'csv' | 'json';

/** The largest file an import takes: its bytes, and its rows or items. */
export type ImportLimits = { maxBytes: number; maxRows: number };

/** The description of the export and import of one format's collections. `TChecked` is the data of the check action's reply. */
export type TransferDescription<TChecked extends object = object> = {
  format: InterchangeFormat;
  /** The form actions of the page that opens the dialogs. */
  actions: { export: string; check: string; commit: string };
  /** What the file's name says it holds, in lower-case ASCII. */
  fileSlug: string;
  /** What the admin chooses that the export holds. Without it the export holds everything. */
  exportOptions?: ReadonlyArray<ExportOption>;
  /** The workbook with a sheet per collection that takes the place of the single table. Without it a table file is CSV or the first sheet of a workbook. */
  workbook?: {
    /** The names of its two forms: the common columns, and every column. */
    columns: { common: TranslationKey; all: TranslationKey; hint: TranslationKey };
    /** The hints of the export's file format and the import's file field. */
    formatHint: TranslationKey;
    fileHint: TranslationKey;
    /**
     * Write an exported document as the workbook.
     * @param document - The canonical document.
     * @param ctx - What its words are written with.
     * @param options - The project's locales, default first, and whether it has every sheet and column.
     */
    write(
      document: object,
      ctx: ImportMessageContext,
      options: { locales: ReadonlyArray<string>; extended: boolean }
    ): Promise<Blob>;
  };
  /** @defaultValue `IMPORT_LIMITS` */
  limits?: ImportLimits;
  /** Plan an import over the reply of the check action. */
  plan(input: PlanImportInput<TChecked>): ImportPlan;
  /** How an updated row's meta line names the row its `reference` holds, such as the category a question is in. */
  rowReference?: {
    /**
     * The display names of the rows that a row may refer to, by external id.
     * @param checked - The data of the check action's reply, or `null` before it.
     * @param plan - The plan.
     * @param text - The text of a localized value in the UI locale.
     */
    names(
      checked: TChecked | null,
      plan: ImportPlan,
      text: (value: LocalizedString | null | undefined) => string
    ): Record<string, string>;
    /** The words that name it. */
    text: (name: string) => { key: TranslationKey; params: Record<string, unknown> };
  };
  /** What a row that needs confirmation shows. */
  RowDetails?: Component<ImportRowDetailsProps>;
  texts: TransferTexts;
};
