import { planImport } from './import/planImport';
import type { InterchangeFormat } from '@openvaa/app-shared';
import type { EventAttributes } from '#lib/analytics/events.schema.ts';
import type { TranslationKey } from '#types/index.ts';
import type { AdminCollection } from './collectionDescription';
import type {
  ExportOption,
  PlanImportInput,
  TransferDescription,
  TransferTexts
} from './import/importDescription.type';
import type { CheckedReply } from './import/importPlan.type';
import type { ImportRules } from './import/planImport';

/** What the export and import of described collections is made from. */
export type CollectionTransferInput<TSlug extends string = string> = {
  format: InterchangeFormat;
  /** The description of every collection of the format. */
  collections: ReadonlyArray<AdminCollection>;
  /** What the file's name says it holds, in lower-case ASCII. */
  fileSlug: TSlug;
  /** The rules the collections add to the planner's, or a function from what a plan is made of to them. */
  rules?: ImportRules | ((input: PlanImportInput<Pick<CheckedReply, 'stored'>>) => ImportRules);
  /** See {@link TransferDescription.exportOptions}. */
  exportOptions?: ReadonlyArray<ExportOption>;
  /** The labels of the members of the collections' records, each by `<field>.<member>`. */
  memberLabels?: Readonly<Record<string, TranslationKey>>;
  /** The words that differ from the generic ones, such as those of the rules' own issues. */
  texts?: Partial<Omit<TransferTexts, 'sentences' | 'kinds' | 'fieldLabel'>> & {
    sentences?: Partial<TransferTexts['sentences']>;
  };
};

/** The description of an export and import that the shared pages and server functions take. */
export type CollectionTransfer<TSlug extends string = string> = TransferDescription<Pick<CheckedReply, 'stored'>> & {
  fileSlug: TSlug;
};

/** A transfer that the shared Import and Export buttons serve and that their usage events name by its `fileSlug`. */
export type TrackedTransfer = CollectionTransfer<EventAttributes<'adminRows_exported'>['transfer']>;

/**
 * Describe the export and import of the collections of a format. Every collection of the format must be described; a missing one is a mistake in the code and throws.
 * @param input - See {@link CollectionTransferInput}.
 * @returns The description that the shared dialogs and the server's functions take.
 */
export function defineCollectionTransfer<TSlug extends string>({
  format,
  collections,
  fileSlug,
  rules,
  exportOptions,
  memberLabels = {},
  texts
}: CollectionTransferInput<TSlug>): CollectionTransfer<TSlug> {
  const byName = new Map<string, AdminCollection>(collections.map((collection) => [collection.name, collection]));
  const missing = Object.keys(format.collections).filter((name) => !byName.has(name));
  if (missing.length > 0) throw new Error(`The transfer ${fileSlug} has no description of ${missing.join(', ')}.`);
  const byKind = new Map(collections.map((collection) => [collection.interchange.kind, collection]));

  return {
    format,
    actions: TRANSFER_ACTIONS,
    fileSlug,
    exportOptions,
    plan: (input) => {
      const { checked, ...rest } = input;
      const own = typeof rules === 'function' ? rules(input) : rules;
      return planImport({ ...rest, format, stored: checked.stored, rules: own });
    },
    texts: {
      ...texts,
      sentences: { ...TRANSFER_SENTENCES, ...texts?.sentences },
      kinds: Object.fromEntries(
        collections.map(({ interchange, texts: { kind, title } }) => [
          interchange.kind,
          { name: kind, collection: title, refused: 'adminApp.collections.transfer.refused' }
        ])
      ),
      fieldLabel: (field, kind) =>
        byKind.get(kind)?.fields[field]?.label ?? SHARED_FIELDS[field] ?? memberLabels[field],
      valueLabel: (ref, value) => texts?.valueLabel?.(ref, value) ?? optionLabel(collections, ref, value)
    }
  };
}

/** The form actions of a page with an export and import, as `transferActions` makes them. */
export const TRANSFER_ACTIONS = { export: 'exportRows', check: 'checkImport', commit: 'commitImport' } as const;

/** The generic sentences of the dialogs. */
export const TRANSFER_SENTENCES: TransferTexts['sentences'] = {
  exportTitle: 'adminApp.collections.transfer.exportTitle',
  exportScope: 'adminApp.collections.transfer.exportScope',
  importTitle: 'adminApp.collections.transfer.importTitle',
  importIntro: 'adminApp.collections.transfer.importIntro',
  checking: 'adminApp.collections.transfer.checking',
  checkFailed: 'adminApp.collections.transfer.checkFailed',
  absent: 'adminApp.collections.transfer.absent',
  noChanges: 'adminApp.collections.transfer.noChanges',
  serverCheckPending: 'adminApp.collections.transfer.serverCheckPending',
  reasonNothing: 'adminApp.collections.transfer.reasonNothing',
  stale: 'adminApp.collections.transfer.stale',
  refusedInvalid: 'adminApp.collections.transfer.refusedInvalid',
  refusedForbidden: 'adminApp.collections.transfer.refusedForbidden',
  created: 'adminApp.collections.transfer.created',
  storedUnservedLocales: 'adminApp.collections.transfer.storedUnservedLocales',
  not_an_object: 'adminApp.collections.transfer.notAnObject',
  unsupported_format: 'adminApp.collections.transfer.unsupportedFormat',
  unknown_kind: 'adminApp.collections.transfer.unknownKind',
  cell_not_allowed_for_kind: 'adminApp.collections.transfer.cellNotAllowed'
};

/** The labels of the fields every collection has. */
const SHARED_FIELDS: Readonly<Record<string, TranslationKey>> = {
  external_id: 'adminApp.collections.editor.externalId',
  sort_order: 'adminApp.import.changes.fields.sortOrder',
  color: 'adminApp.import.changes.fields.color',
  subtype: 'adminApp.import.changes.fields.subtype',
  custom_data: 'adminApp.import.changes.fields.customData'
};

/** The words of a choice that the change table shows. A value two collections word differently is shown as the first words it. */
function optionLabel(
  collections: ReadonlyArray<AdminCollection>,
  ref: Parameters<NonNullable<TransferTexts['valueLabel']>>[0],
  value: unknown
): TranslationKey | undefined {
  if (ref.at !== 'field' || typeof value !== 'string') return undefined;
  for (const { fields } of collections) {
    const label = fields[ref.field]?.options?.[value];
    if (label) return label;
  }
}
