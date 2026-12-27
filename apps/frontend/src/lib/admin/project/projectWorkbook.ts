import { collectionsOf, GUIDE_SHEET, namedColumn, PROJECT_FORMAT, projectSheets } from '@openvaa/app-shared';
import { CHOICE_QUESTION_TYPE } from '@openvaa/data';
import { columnLabel } from '#lib/admin/collections/import/importMessages.ts';
import { writeXlsxWorkbook } from '#lib/admin/collections/import/xlsx.ts';
import { ucFirst } from '#lib/utils/text/ucFirst.ts';
import { answerColumn, BOOLEAN_LIST, fieldCheck, neededColumn, valueLabel } from './workbookChecks';
import { cellOf, missingFormula, rowRange, rowsFormula } from './workbookFormulas';
import type { InterchangeCollection, InterchangeQuestion, SheetLink } from '@openvaa/app-shared';
import type { ImportMessageContext } from '#lib/admin/collections/import/importMessages.ts';
import type { WorkbookColumn, WorkbookSheet } from '#lib/admin/collections/import/xlsx.ts';
import type { SheetContext } from './workbookChecks';

/**
 * The workbook of a project: the sheets of its document with a guide before them, and in each column what the spreadsheet program can check while it is filled in. The checks come from the fields of the project format, so they say what the import will. The import checks everything again.
 */

/** How many choices a question that has them needs. */
const FIRST_CHOICES = 2;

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
  return [guide(described, collections, words, locales[0]), ...described];
}

/** The first sheet: how the workbook is filled in, what each sheet holds and what each fixed value means. */
function guide(
  sheets: ReadonlyArray<WorkbookSheet>,
  collections: ReadonlyMap<string, InterchangeCollection>,
  words: ImportMessageContext,
  defaultLocale: string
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
      ...(['order', 'ids', 'help', 'more', 'marked', 'answers', 'import'] as const).map((key) => [
        '',
        t(`adminApp.project.workbook.guide.${key}`, { locale: defaultLocale })
      ])
    ],
    [
      [t('adminApp.project.workbook.guide.sheet'), t('adminApp.project.workbook.guide.holds')],
      ...sheets.map(({ name }) => [
        name,
        ucFirst(t(description.texts.kinds[collections.get(name)!.kind].collection), words.locale)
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
  const inRow = {
    missing: missingFormula(cell, rowRange(header)),
    line: t('adminApp.project.workbook.checks.neededRow')
  };
  switch (column?.kind) {
    case 'item': {
      const link = PROJECT_FORMAT.sheetLinks.find(({ from, column }) => from === ctx.name && column === text);
      if (link) return neededColumn(linkColumn(link, title, ctx), title, inRow);
      const field = collection.fields[column.column];
      const need = field.type === 'externalId' || !field.schema.isOptional() ? inRow : undefined;
      return neededColumn(
        {
          width: field.type === 'externalId' ? 20 : 24,
          isText: field.codec !== 'boolean' && field.codec !== 'number' && field.type !== 'date',
          check: fieldCheck(column.column, field, { title, cell, need }, ctx)
        },
        title,
        need
      );
    }
    case 'record': {
      const field = collection.fields[column.field].members![column.member];
      const group = `${column.field}.${column.index + 1}`;
      const cells = header.filter((other) => other.startsWith(`${group}.`));
      const need = field.schema.isOptional()
        ? undefined
        : {
            missing: missingFormula(cell, rowRange(header, cells[0], cells.at(-1))),
            line: t('adminApp.project.workbook.checks.neededGroup', { group })
          };
      return neededColumn(
        {
          width: 24,
          isText: field.codec === 'text',
          check: fieldCheck(`${column.field}.${column.member}`, field, { title, cell, need }, ctx)
        },
        title,
        need
      );
    }
    case 'localized': {
      const isName = column.field === 'name' && column.locale === defaultLocale;
      return neededColumn({ width: 40, isText: true }, title, isName ? inRow : undefined);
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
      if (!isFirst || !header.includes('type') || header.includes('choices')) return { width: 24, isText: true };
      const types = Object.values(CHOICE_QUESTION_TYPE).map((type) => `${cellOf(header, 'type')}="${type}"`);
      return neededColumn({ width: 24, isText: true }, title, {
        missing: `AND(OR(${types.join(',')}),ISBLANK(${cell}))`,
        line: t('adminApp.project.workbook.checks.neededChoices')
      });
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
function linkColumn({ to }: SheetLink, title: string, { words: { t } }: SheetContext): WorkbookColumn {
  return {
    width: 24,
    isText: true,
    check: {
      type: 'list',
      formula: rowsFormula(to),
      title,
      prompt: t('adminApp.project.workbook.checks.link', { sheet: to }),
      error: t('adminApp.project.workbook.checks.notOneLink', { sheet: to })
    }
  };
}
