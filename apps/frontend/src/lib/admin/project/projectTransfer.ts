import { PROJECT_FORMAT } from '@openvaa/app-shared';
import { TRANSFER_ACTIONS, TRANSFER_SENTENCES } from '#lib/admin/collections/collectionTransfer.ts';
import { planImport } from '#lib/admin/collections/import/planImport.ts';
import { IMPORT_LIMITS } from '#lib/admin/collections/import/readImportFile.ts';
import { ENTITY_CONTENT_OPTIONS, ENTITY_EXPORT_OPTIONS, ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { questionCounts } from '#lib/admin/questions/import/planQuestionImport.ts';
import { QUESTION_TRANSFER, QUESTION_TRANSFER_TEXTS } from '#lib/admin/questions/import/questionTransfer.ts';
import { STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
import { projectRules } from './projectRules';
import type { CollectionTransfer } from '#lib/admin/collections/collectionTransfer.ts';
import type { TransferTexts } from '#lib/admin/collections/import/importDescription.type.ts';

/**
 * The export and import of a whole project: its electoral structure, questions and entities in one file, a workbook with a sheet per collection or JSON, each collection with the words and rules of its own export and import.
 */

/** The words of the parts, in the format's order. */
const PARTS: ReadonlyArray<TransferTexts> = [STRUCTURE_TRANSFER.texts, QUESTION_TRANSFER_TEXTS, ENTITY_TRANSFER.texts];

/** A larger file than a list takes, since the answers of every entity are in it. The request stays within `BODY_SIZE_LIMIT` and the import's time limit. */
const PROJECT_LIMITS = { ...IMPORT_LIMITS, maxBytes: 12 * 1024 * 1024 };

/** The export and import of a whole project. */
export const PROJECT_TRANSFER: CollectionTransfer<'project'> = {
  format: PROJECT_FORMAT,
  actions: TRANSFER_ACTIONS,
  fileSlug: 'project',
  workbook: {
    columns: {
      common: 'adminApp.project.workbook.columns.common',
      all: 'adminApp.project.workbook.columns.all',
      hint: 'adminApp.project.workbook.columns.hint'
    },
    formatHint: 'adminApp.project.workbook.formatHint',
    fileHint: 'adminApp.project.workbook.fileHint',
    // The workbook's words are loaded only when one is written.
    write: async (...args) => (await import('./projectWorkbook')).writeProjectWorkbook(...args)
  },
  limits: PROJECT_LIMITS,
  exportOptions: ENTITY_CONTENT_OPTIONS.map((option) =>
    // The hint is about a table's columns.
    option.key === ENTITY_EXPORT_OPTIONS.answers ? { ...option, hint: undefined, initial: true } : option
  ),
  plan: (input) => {
    const { checked, ...rest } = input;
    const plan = planImport({ ...rest, format: PROJECT_FORMAT, stored: checked.stored, rules: projectRules(input) });
    return { ...plan, summary: { ...plan.summary, ...questionCounts(plan) } };
  },
  rowReference: QUESTION_TRANSFER.rowReference,
  RowDetails: QUESTION_TRANSFER.RowDetails,
  texts: {
    sentences: {
      ...TRANSFER_SENTENCES,
      exportTitle: 'adminApp.project.transfer.exportTitle',
      exportScope: 'adminApp.project.transfer.exportScope',
      importTitle: 'adminApp.project.transfer.importTitle',
      importIntro: 'adminApp.project.transfer.importIntro'
    },
    kinds: merged(({ kinds }) => kinds),
    fieldLabel: (field, kind) => PARTS.find(({ kinds }) => Object.hasOwn(kinds, kind))?.fieldLabel(field, kind),
    valueLabel: (ref, value) => {
      for (const { valueLabel } of PARTS) {
        const label = valueLabel?.(ref, value);
        if (label) return label;
      }
    },
    issues: merged(({ issues }) => issues),
    notices: merged(({ notices }) => notices),
    refusals: merged(({ refusals }) => refusals),
    summary: QUESTION_TRANSFER_TEXTS.summary,
    result: ENTITY_TRANSFER.texts.result,
    pendingParents: ENTITY_TRANSFER.texts.pendingParents,
    codes: ENTITY_TRANSFER.texts.codes,
    confirm: QUESTION_TRANSFER_TEXTS.confirm
  }
};

/** One group of words of every part together. */
function merged<TValue>(
  of: (texts: TransferTexts) => Readonly<Record<string, TValue>> | undefined
): Record<string, TValue> {
  return Object.assign({}, ...PARTS.map(of));
}
