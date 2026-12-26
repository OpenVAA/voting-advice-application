import {
  collectionsOf,
  encodeTextList,
  GUIDE_SHEET,
  namedColumn,
  PROJECT_FORMAT,
  projectSheets
} from '@openvaa/app-shared';
import { CHOICE_QUESTION_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { columnLabel } from '#lib/admin/collections/import/importMessages.ts';
import { LAST_CHECKED_ROW, writeXlsxWorkbook } from '#lib/admin/collections/import/xlsx.ts';
import { CATEGORY_TYPE_KEYS, QUESTION_TYPE_KEYS } from '#lib/admin/questions/labels.ts';
import { translate } from '#lib/i18n/index.ts';
import type { InterchangeCollection, InterchangeField, InterchangeQuestion, SheetLink } from '@openvaa/app-shared';
import type { ImportMessageContext } from '#lib/admin/collections/import/importMessages.ts';
import type { WorkbookCheck, WorkbookColumn, WorkbookSheet } from '#lib/admin/collections/import/xlsx.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The workbook of a project: the sheets of its document with a guide before them, and in each column what the spreadsheet program can check while it is filled in. The checks come from the fields of the project format, so they say what the import will. The import checks everything again.
 */

/** The longest list of values a check can hold in its formula. */
const MAX_LIST_LENGTH = 255;

/** The list of a boolean column. */
const BOOLEAN_LIST = '"TRUE,FALSE"';

/** How many choices a question that has them needs. */
const FIRST_CHOICES = 2;

/** The values with a label of their own that the change table does not word. */
const VALUE_KEYS: Readonly<Record<string, Readonly<Record<string, TranslationKey>>>> = {
  type: QUESTION_TYPE_KEYS,
  category_type: CATEGORY_TYPE_KEYS
};

/** What the columns of a sheet are described with. */
type SheetContext = {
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

/**
 * Write the workbook of a project.
 * @param document - The canonical project document.
 * @param words - What its texts are written with.
 * @param options - The project's locales, default first, and whether every sheet and column is written.
 */
export async function writeProjectWorkbook(
  document: object,
  words: ImportMessageContext,
  options: { locales: ReadonlyArray<string>; extended: boolean }
): Promise<Blob> {
  return writeXlsxWorkbook(projectWorkbook(document, words, options));
}

/**
 * The sheets of a project's workbook with their checks, the guide first.
 * @param document - The canonical project document.
 * @param words - What its texts are written with.
 * @param options - The project's locales, default first, and whether every sheet and column is written.
 */
export function projectWorkbook(
  document: object,
  words: ImportMessageContext,
  { locales, extended }: { locales: ReadonlyArray<string>; extended: boolean }
): Array<WorkbookSheet> {
  const sheets = projectSheets(document, { locales, extended });
  const collections = new Map<string, InterchangeCollection>(collectionsOf(PROJECT_FORMAT));
  const { questions } = document as { questions: Array<InterchangeQuestion> };
  const shared = {
    sheets: new Set(sheets.map(({ name }) => name)),
    questions: new Map(questions.map((question) => [question.external_id, question])),
    defaultLocale: locales[0]
  };
  const described = sheets.map(({ name, rows }) => {
    const collection = collections.get(name)!;
    const ctx = { ...shared, name, collection, header: rows[0], words: { ...words, kind: collection.kind } };
    const columns = rows[0].map((text) => describeColumn(text, ctx));
    // A boolean is written as the spreadsheet program writes one, which is also what the list offers.
    const [header, ...data] = rows;
    const written = data.map((row) =>
      row.map((value, index) => (columns[index].check?.formula === BOOLEAN_LIST ? value.toUpperCase() : value))
    );
    return { name, rows: [header, ...written], header: true, columns };
  });
  return [guide(described, collections, words), ...described];
}

/** The first sheet: how the workbook is filled in, what each sheet holds and what each fixed value means. */
function guide(
  sheets: ReadonlyArray<WorkbookSheet>,
  collections: ReadonlyMap<string, InterchangeCollection>,
  words: ImportMessageContext
): WorkbookSheet {
  const { t, description } = words;
  const values = sheets.flatMap(({ name, rows }) =>
    Object.entries(collections.get(name)!.fields).flatMap(([field, { values: own = [] }]) =>
      rows[0].includes(field)
        ? own.map((value) => [`${name}: ${field}`, value, valueLabel(field, value, words) ?? ''])
        : []
    )
  );
  const parts: Array<Array<Array<string>>> = [
    [
      [t('adminApp.project.workbook.guide.title')],
      ...(['order', 'ids', 'help', 'marked', 'answers', 'import'] as const).map((key) => [
        '',
        t(`adminApp.project.workbook.guide.${key}`)
      ])
    ],
    [
      [t('adminApp.project.workbook.guide.sheet'), t('adminApp.project.workbook.guide.holds')],
      ...sheets.map(({ name }) => [
        name,
        capitalized(t(description.texts.kinds[collections.get(name)!.kind].collection), words.locale)
      ])
    ],
    [
      [
        t('adminApp.project.workbook.guide.column'),
        t('adminApp.project.workbook.guide.value'),
        t('adminApp.project.workbook.guide.meaning')
      ],
      ...values
    ]
  ];
  const rows: Array<Array<string>> = [];
  const headings = parts.map((part) => rows.push(...part, []) - part.length - 1);
  return {
    name: GUIDE_SHEET,
    header: false,
    headings,
    columns: [{ width: 36 }, { width: 60 }, { width: 60 }],
    rows: [...rows, ['format_version', String(PROJECT_FORMAT.version)]]
  };
}

/** A column with its width, its check and when it must still be filled. */
function describeColumn(text: string, ctx: SheetContext): WorkbookColumn {
  const { collection, header, defaultLocale, words } = ctx;
  const title = columnLabel(text, words);
  const column = namedColumn(PROJECT_FORMAT.table, text);
  const cell = cellOf(header, text);
  const { t } = words;
  switch (column?.kind) {
    case 'item': {
      const link = PROJECT_FORMAT.sheetLinks.find(({ from, column }) => from === ctx.name && column === text);
      if (link) return linkColumn(link, { title, cell }, ctx);
      const field = collection.fields[column.column];
      const isNeeded = field.type === 'externalId' || !field.schema.isOptional();
      return {
        width: field.type === 'externalId' ? 20 : 24,
        isText: field.codec !== 'boolean' && field.codec !== 'number' && field.type !== 'date',
        check: fieldCheck(column.column, field, { title, cell }, ctx),
        ...(isNeeded ? { missing: `AND(COUNTA(${rowRange(header)})>0,ISBLANK(${cell}))` } : {})
      };
    }
    case 'record': {
      const field = collection.fields[column.field].members![column.member];
      const group = header.filter((other) => other.startsWith(`${column.field}.${column.index + 1}.`));
      return {
        width: 24,
        isText: field.codec === 'text',
        check: fieldCheck(`${column.field}.${column.member}`, field, { title, cell }, ctx),
        ...(field.schema.isOptional()
          ? {}
          : { missing: `AND(COUNTA(${rowRange(header, group[0], group.at(-1))})>0,ISBLANK(${cell}))` })
      };
    }
    case 'localized': {
      const isName = column.field === 'name' && column.locale === defaultLocale;
      return {
        width: 40,
        isText: true,
        ...(isName ? { missing: `AND(COUNTA(${rowRange(header)})>0,ISBLANK(${cell}))` } : {})
      };
    }
    case 'path': {
      const { dotted } = column;
      if (dotted.choiceId === undefined) return { width: 24, isText: true };
      if (dotted.key === 'normalizableValue')
        return {
          width: 14,
          check: { type: 'decimal', title, prompt: t('adminApp.project.workbook.checks.choiceValue') }
        };
      const isFirst = header
        .filter((other) => other.startsWith('choices.') && other.endsWith(`.label.${defaultLocale}`))
        .slice(0, FIRST_CHOICES)
        .includes(text);
      const types = Object.values(CHOICE_QUESTION_TYPE).map((type) => `${cellOf(header, 'type')}="${type}"`);
      return {
        width: 24,
        isText: true,
        ...(isFirst && header.includes('type') && !header.includes('choices')
          ? { missing: `AND(OR(${types.join(',')}),ISBLANK(${cell}))` }
          : {})
      };
    }
    case 'answer': {
      if (column.locale !== undefined) return { width: 30, isText: true };
      const question = ctx.questions.get(column.question);
      return { width: 24, ...(question ? answerColumn(question, words) : { isText: true }) };
    }
    default:
      return { width: 24, isText: true };
  }
}

/** The column that names the rows of another sheet the row belongs to: usually one, so it is a list, but several can be written. */
function linkColumn(
  { to }: SheetLink,
  { title, cell }: { title: string; cell: string },
  { header, words: { t } }: SheetContext
): WorkbookColumn {
  return {
    width: 24,
    isText: true,
    check: {
      type: 'list',
      formula: rowsFormula(to),
      title,
      prompt: t('adminApp.project.workbook.checks.link', { sheet: to }),
      error: t('adminApp.project.workbook.checks.notOneLink', { sheet: to })
    },
    missing: `AND(COUNTA(${rowRange(header)})>0,ISBLANK(${cell}))`
  };
}

/** The check of a field's cells. */
function fieldCheck(
  key: string,
  field: InterchangeField,
  { title, cell }: { title: string; cell: string },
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
        prompt: fitted(meanings) ?? t('adminApp.project.workbook.checks.choice', { sheet: GUIDE_SHEET }),
        error: t('adminApp.project.workbook.checks.notInList')
      };
    }
    case 'boolean':
      return {
        type: 'list',
        formula: BOOLEAN_LIST,
        strict,
        title,
        prompt: t(
          key === 'draft' ? 'adminApp.project.workbook.checks.draft' : 'adminApp.project.workbook.checks.boolean'
        ),
        error: t('adminApp.project.workbook.checks.notInList')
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
function answerColumn(
  { type, name, choices = [] }: InterchangeQuestion,
  words: ImportMessageContext
): Pick<WorkbookColumn, 'isText' | 'check'> {
  const { t, locale } = words;
  const title = translate(name ?? null, locale).trim();
  switch (type) {
    case QUESTION_TYPE.Boolean:
      return {
        check: {
          type: 'list',
          formula: BOOLEAN_LIST,
          title,
          prompt: `${title}\n${t('adminApp.project.workbook.checks.boolean')}`,
          error: t('adminApp.project.workbook.checks.notInList')
        }
      };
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
      const meanings = choices.map(({ id, label }) =>
        labelled(id, typeof label === 'string' ? label : translate(label, locale))
      );
      const intro = isOne ? title : `${title}\n${t('adminApp.project.workbook.checks.severalChoices')}`;
      return {
        isText: true,
        check: {
          type: list ? 'list' : 'none',
          formula: list,
          title,
          prompt: `${intro}\n${meanings.join('\n')}`,
          error: t('adminApp.project.workbook.checks.notInList')
        }
      };
    }
    default:
      return { isText: true, check: { type: 'none', title, prompt: title } };
  }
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

function capitalized(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** The label of one of a field's fixed values. */
function valueLabel(field: string, value: string, { t, description }: ImportMessageContext): string | undefined {
  const key = VALUE_KEYS[field]?.[value] ?? description.texts.valueLabel?.({ at: 'field', field }, value);
  return key && t(key);
}

function labelled(value: string, label: string | undefined): string {
  return label ? `${value} = ${label}` : value;
}

/** The lines of a prompt, unless they are too long for one. */
function fitted(lines: ReadonlyArray<string>): string | undefined {
  const text = lines.join('\n');
  return text.length <= MAX_LIST_LENGTH ? text : undefined;
}

/** The formula of a list of values, or `undefined` where a formula cannot hold it. */
function listFormula(values: ReadonlyArray<string>): string | undefined {
  const text = values.join(',');
  const isPlain =
    values.length > 0 && values.every((value) => encodeTextList([value]) === value && !value.includes('"'));
  return isPlain && text.length <= MAX_LIST_LENGTH ? `"${text}"` : undefined;
}

/** The external ids of a sheet, of its filled rows alone, so that the list does not end in thousands of empty lines. */
function rowsFormula(sheet: string): string {
  return `OFFSET(${sheet}!$A$2,0,0,MAX(1,COUNTA(${sheet}!$A$2:$A$${LAST_CHECKED_ROW})),1)`;
}

/** A column's cell on the first data row, its column fixed. */
function cellOf(header: ReadonlyArray<string>, text: string): string {
  return `$${letterOf(header.indexOf(text))}2`;
}

/** The cells of the first data row from one column to another, by default all of them. */
function rowRange(header: ReadonlyArray<string>, from = header[0], to = header.at(-1)!): string {
  return `${cellOf(header, from)}:${cellOf(header, to)}`;
}

/** The letters of a column by its 0-based index. */
function letterOf(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : `${letterOf(Math.floor(index / 26) - 1)}${letter}`;
}
