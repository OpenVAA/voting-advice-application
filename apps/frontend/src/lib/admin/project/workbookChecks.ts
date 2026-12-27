import { GUIDE_SHEET } from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { cut, LAST_CHECKED_ROW, MAX_PROMPT_LENGTH } from '#lib/admin/collections/import/xlsx.ts';
import { CATEGORY_TYPE_KEYS, QUESTION_TYPE_KEYS } from '#lib/admin/questions/labels.ts';
import { translate } from '#lib/i18n/index.ts';
import { letterOf, listFormula, rowsFormula } from './workbookFormulas';
import type { InterchangeCollection, InterchangeField, InterchangeQuestion, PROJECT_FORMAT } from '@openvaa/app-shared';
import type { ImportMessageContext } from '#lib/admin/collections/import/importMessages.ts';
import type { WorkbookCheck, WorkbookColumn } from '#lib/admin/collections/import/xlsx.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * What the spreadsheet program checks in the columns of a project's workbook, and what it says beside a chosen cell.
 */

/** The list of a boolean column. */
export const BOOLEAN_LIST = '"TRUE,FALSE"';

/** The sheet that says what each choice of a question means. */
const QUESTIONS_SHEET: keyof typeof PROJECT_FORMAT.collections = 'questions';

/** The values with a label of their own that the change table does not word. */
const VALUE_KEYS: Readonly<Record<string, Readonly<Record<string, TranslationKey>>>> = {
  type: QUESTION_TYPE_KEYS,
  category_type: CATEGORY_TYPE_KEYS
};

/** What the columns of a sheet are described with. */
export type SheetContext = {
  /** The sheet's name. */
  name: string;
  collection: InterchangeCollection;
  header: ReadonlyArray<string>;
  /** The names of the sheets in the workbook. */
  sheets: ReadonlySet<string>;
  /** The questions of the document, by external id. */
  questions: ReadonlyMap<string, InterchangeQuestion>;
  defaultLocale: string;
  /** The message context, with the sheet's kind. */
  words: ImportMessageContext;
};

/** When a cell must be filled: the formula that is true where it is still empty, and the line that says so. */
export type ColumnNeed = { missing: string; line: string };

/**
 * A column that must be filled, which says when before anything else its message says.
 * @param column - The column.
 * @param title - The title of its message, where it has no check.
 * @param need - When it must be filled; without it the column is left as it is.
 */
export function neededColumn(column: WorkbookColumn, title: string, need: ColumnNeed | undefined): WorkbookColumn {
  if (!need) return column;
  const { check } = column;
  return {
    ...column,
    missing: need.missing,
    check: check ? { ...check, prompt: `${need.line}\n${check.prompt}` } : { type: 'none', title, prompt: need.line }
  };
}

/**
 * The check of a field's cells.
 * @param key - The field, a record's value as `nominations.election`.
 * @param field - Its description.
 * @param at - The column's title and first cell, and when it must be filled, whose line takes its part of the prompt.
 * @param ctx - The sheet.
 */
export function fieldCheck(
  key: string,
  field: InterchangeField,
  { title, cell, need }: { title: string; cell: string; need?: ColumnNeed },
  { header, sheets, words }: SheetContext
): WorkbookCheck | undefined {
  const { t } = words;
  // A value the import can clear must also take the word that clears it.
  const strict = !field.clearable;
  const { reference, values } = field;
  const sheet = reference && sheets.has(reference.to) ? reference.to : undefined;
  switch (field.type) {
    case 'externalId': {
      const column = letterOf(header.indexOf('external_id'));
      return {
        type: 'custom',
        formula: `COUNTIF($${column}$2:$${column}$${LAST_CHECKED_ROW},${cell})=1`,
        title,
        prompt: t('adminApp.project.workbook.checks.externalId'),
        error: t('adminApp.project.workbook.checks.repeatedId')
      };
    }
    case 'choice': {
      const list = listFormula(values ?? []);
      const meanings = (values ?? []).map((value) => labelled(value, valueLabel(key, value, words)));
      return {
        type: list ? 'list' : 'none',
        formula: list,
        strict,
        title,
        prompt: fitted(meanings, need?.line) ?? t('adminApp.project.workbook.checks.choice', { sheet: GUIDE_SHEET }),
        error: t('adminApp.project.workbook.checks.notInList')
      };
    }
    case 'boolean':
      return {
        ...booleanCheck(title, words),
        strict,
        ...(key === 'draft' ? { prompt: t('adminApp.project.workbook.checks.draft') } : {})
      };
    case 'reference':
      return sheet
        ? {
            type: 'list',
            formula: rowsFormula(sheet),
            title,
            prompt: t('adminApp.project.workbook.checks.reference', { sheet }),
            error: t('adminApp.project.workbook.checks.notOnSheet', { sheet })
          }
        : undefined;
    case 'referenceList':
      return sheet
        ? { type: 'none', title, prompt: t('adminApp.project.workbook.checks.referenceList', { sheet }) }
        : undefined;
    case 'choiceList':
      return {
        type: 'none',
        title,
        prompt: t('adminApp.project.workbook.checks.choiceList', { values: (values ?? []).join(', ') })
      };
    case 'date':
      return dateCheck(title, words);
    case 'number':
      return numberCheck(title, words);
    default:
      return undefined;
  }
}

/** The column of the answers to a question, which says the question and takes what it asks for. */
export function answerColumn(
  { type, name, choices = [] }: InterchangeQuestion,
  words: ImportMessageContext
): Pick<WorkbookColumn, 'isText' | 'check'> {
  const { t, locale } = words;
  const title = translate(name ?? null, locale).trim();
  switch (type) {
    case QUESTION_TYPE.Boolean: {
      const check = booleanCheck(title, words);
      return { check: { ...check, prompt: questionPrompt(title, check.prompt) } };
    }
    case QUESTION_TYPE.Number:
      return { check: { ...numberCheck(title, words), prompt: title } };
    case QUESTION_TYPE.Date:
      return { check: { ...dateCheck(title, words), prompt: title } };
    case QUESTION_TYPE.SingleChoiceOrdinal:
    case QUESTION_TYPE.SingleChoiceCategorical:
    case QUESTION_TYPE.MultipleChoiceCategorical:
    case QUESTION_TYPE.PreferenceOrder: {
      const ids = choices.map(({ id }) => id);
      const isOne = type === QUESTION_TYPE.SingleChoiceOrdinal || type === QUESTION_TYPE.SingleChoiceCategorical;
      const list = isOne ? listFormula(ids) : undefined;
      const howTo = isOne ? [] : [t('adminApp.project.workbook.checks.severalChoices')];
      const labels = choices.map(({ id, label }) =>
        labelled(id, typeof label === 'string' ? label : translate(label, locale))
      );
      const onSheet = t('adminApp.project.workbook.checks.choicesOnSheet', { sheet: QUESTIONS_SHEET });
      return {
        isText: true,
        check: {
          type: list ? 'list' : 'none',
          formula: list,
          title,
          prompt: questionPrompt(title, fitted([...howTo, ...labels]) ?? [...howTo, onSheet].join('\n')),
          error: t('adminApp.project.workbook.checks.notInList')
        }
      };
    }
    default:
      return { isText: true, check: { type: 'none', title, prompt: title } };
  }
}

/** The label of one of a field's fixed values. */
export function valueLabel(field: string, value: string, { t, description }: ImportMessageContext): string | undefined {
  const key = VALUE_KEYS[field]?.[value] ?? description.texts.valueLabel?.({ at: 'field', field }, value);
  return key && t(key);
}

function booleanCheck(title: string, { t }: ImportMessageContext): WorkbookCheck {
  return {
    type: 'list',
    formula: BOOLEAN_LIST,
    title,
    prompt: t('adminApp.project.workbook.checks.boolean'),
    error: t('adminApp.project.workbook.checks.notInList')
  };
}

function dateCheck(title: string, { t }: ImportMessageContext): WorkbookCheck {
  return {
    type: 'date',
    title,
    prompt: t('adminApp.project.workbook.checks.date'),
    error: t('adminApp.project.workbook.checks.notDate')
  };
}

function numberCheck(title: string, { t }: ImportMessageContext): WorkbookCheck {
  return {
    type: 'decimal',
    title,
    prompt: t('adminApp.project.workbook.checks.number'),
    error: t('adminApp.project.workbook.checks.notNumber')
  };
}

function labelled(value: string, label: string | undefined): string {
  return label ? `${value} = ${label}` : value;
}

/** The lines of a prompt, unless they are too long for one, with the line before them if any. */
function fitted(lines: ReadonlyArray<string>, before?: string): string | undefined {
  const text = lines.join('\n');
  return text.length <= roomBeside(before) ? text : undefined;
}

/** A question and what its answer takes, the question cut to what the rest leaves of a prompt. */
function questionPrompt(question: string, rest: string): string {
  const room = roomBeside(rest);
  return room > 0 ? `${cut(question, room)}\n${rest}` : rest;
}

/** How many characters a prompt has left beside another line. */
function roomBeside(line: string | undefined): number {
  return MAX_PROMPT_LENGTH - (line === undefined ? 0 : line.length + 1);
}
