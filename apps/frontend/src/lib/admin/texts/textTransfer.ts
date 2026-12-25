import { TEXT_FORMAT } from '@openvaa/app-shared';
import { TRANSFER_ACTIONS, TRANSFER_SENTENCES } from '#lib/admin/collections/collectionTransfer.ts';
import { planImport } from '#lib/admin/collections/import/planImport.ts';
import { TEXT_APP_LABELS, TEXT_PROBLEM_LABELS } from './textLabels';
import { TEXT_APPS, textProblems } from './textRules';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { PlanImportInput } from '#lib/admin/collections/import/importDescription.type.ts';
import type { CheckedReply, ImportIssue } from '#lib/admin/collections/import/importPlan.type.ts';
import type { ImportRules } from '#lib/admin/collections/import/planImport.ts';
import type { TextCatalog } from './catalog.type';

/**
 * The export and import of the applications' texts, a translator's sheet with one row per text and one column per language of the project. The sheet holds the text the apps show, and an import stores only what differs from the shipped one.
 */

/** What an import of texts reads besides the texts: the shipped texts that the file names, and how many there are of all. */
export type TextImportContext = { texts: TextCatalog; total: number };

/** The export and import of the applications' texts. */
export const TEXT_TRANSFER: CollectionTransfer<'texts'> = {
  format: TEXT_FORMAT,
  actions: TRANSFER_ACTIONS,
  fileSlug: 'texts',
  exportOptions: TEXT_APPS.map((app) => ({
    key: app,
    label: TEXT_APP_LABELS[app],
    rows: true,
    initial: app === 'voter' || app === 'contestant'
  })),
  plan: (input) => {
    const { checked, ...rest } = input;
    const plan = planImport({ ...rest, format: TEXT_FORMAT, stored: checked.stored, rules: textImportRules(input) });
    const { texts, total } = checked.stored.context as TextImportContext;
    return { ...plan, absentCount: total - Object.keys(texts).length };
  },
  texts: {
    sentences: {
      ...TRANSFER_SENTENCES,
      exportTitle: 'adminApp.texts.transfer.exportTitle',
      exportScope: 'adminApp.texts.transfer.exportScope',
      importTitle: 'adminApp.texts.transfer.importTitle',
      importIntro: 'adminApp.texts.transfer.importIntro',
      absent: 'adminApp.texts.transfer.absent',
      noChanges: 'adminApp.texts.transfer.noChanges',
      reasonNothing: 'adminApp.texts.transfer.noChanges'
    },
    kinds: {
      text: {
        name: 'adminApp.texts.transfer.kind',
        collection: 'adminApp.texts.title',
        refused: 'adminApp.collections.transfer.refused'
      }
    },
    fieldLabel: (field) => (field === 'text' ? 'adminApp.texts.transfer.kind' : undefined),
    issues: Object.fromEntries(
      Object.entries(TEXT_PROBLEM_LABELS).map(([code, key]) => [
        code,
        { key, params: ({ params }: ImportIssue) => (params ?? {}) as Record<string, unknown> }
      ])
    ),
    notices: { unknownTexts: { key: 'adminApp.texts.transfer.unknownTexts', params: ({ params }) => params } }
  }
};

/** The rules of an import of texts. */
function textImportRules({ patch, checked: { stored } }: PlanImportInput<Pick<CheckedReply, 'stored'>>): ImportRules {
  const { texts } = stored.context as TextImportContext;
  const named = (patch as unknown as { texts: Array<{ item: { external_id: string } }> }).texts;
  const unknown = [...new Set(named.map(({ item }) => item.external_id))].filter((key) => !Object.hasOwn(texts, key));
  return {
    itemIssues: ({ row, merged, stored: before }) => {
      if (!before) return [];
      const shown = before.item.text as Record<string, string>;
      return Object.entries((merged.text ?? {}) as Record<string, string>)
        .filter(([locale, text]) => text !== shown[locale])
        .flatMap(([locale, text]) =>
          textProblems(text, locale, texts[row.externalId]).map(({ code, params }) => ({
            code,
            path: ['text', locale],
            params
          }))
        );
    },
    // A text the apps no longer have may still be in a sheet that a translator returns after an update.
    complete: (rows) => rows.filter(({ stored: known }) => known),
    fileNotices: () =>
      unknown.length > 0
        ? [{ code: 'unknownTexts', params: { count: unknown.length, keys: unknown.slice(0, 10).join(', ') } }]
        : []
  };
}
