/**
 * The import's wording: every code has a message in the English catalogue, each issue's parameters are mapped onto its message's placeholders, every message carries its location, and refusals are worded by reply code alone.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INTERCHANGE_CLEAR_TOKEN, INTERCHANGE_ERROR_CODES } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { IMPORT_PLAN_ISSUE_CODES, QUESTION_NOTICE_CODES } from '#lib/admin/questions/import/importPlan.type.ts';
import { QUESTION_TRANSFER } from '#lib/admin/questions/import/questionTransfer.ts';
import {
  changeLabel,
  commitRefusalKey as refusalKey,
  fileLine,
  issueMessage,
  languageList,
  noticeMessage,
  refusedRowsMessage,
  sourceLocation
} from './importMessages';
import { SHARED_NOTICE_CODES } from './importPlan.type';
import type { InterchangeIssue } from '@openvaa/app-shared';
import type { ImportMessageContext } from './importMessages';
import type { ImportIssue, ImportNotice } from './importPlan.type';

const CATALOGUE = JSON.parse(
  readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'messages', 'en', 'adminApp.import.json'), 'utf8')
) as Record<string, Record<string, Record<string, unknown>>>;
const IMPORT = CATALOGUE['adminApp.import'];

const keys: Array<string> = [];

function t(key: string, params?: Record<string, unknown>): string {
  keys.push(key);
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const CTX: ImportMessageContext = {
  t,
  locale: 'en',
  localeNames: { en: 'English', fi: 'Suomi', sv: 'Svenska' },
  description: QUESTION_TRANSFER
};

function commitRefusalKey(type: string): string {
  return refusalKey(type, QUESTION_TRANSFER.texts);
}

const I = 'adminApp.import.issues';
const N = 'adminApp.import.notices';
const C = 'adminApp.import.changes';

/** The notices whose message is the same for every collection. */
const OWN_NOTICE_CODES = [...SHARED_NOTICE_CODES, ...QUESTION_NOTICE_CODES].filter(
  (code) => code !== 'storedUnservedLocales'
);

function issue(value: Partial<InterchangeIssue> & Pick<InterchangeIssue, 'code'>): ImportIssue {
  return { path: [], ...value } as ImportIssue;
}

describe('catalogue coverage', () => {
  it.each([...INTERCHANGE_ERROR_CODES, ...IMPORT_PLAN_ISSUE_CODES])('has a message for the issue %s', (code) => {
    expect(IMPORT.issues).toHaveProperty([code]);
  });

  it.each(OWN_NOTICE_CODES)('has a message for the notice %s', (code) => {
    expect(IMPORT.notices).toHaveProperty([code]);
  });

  it.each([...INTERCHANGE_ERROR_CODES, ...IMPORT_PLAN_ISSUE_CODES])('words the issue %s with its own key', (code) => {
    expect(issueMessage(issue({ code } as InterchangeIssue), CTX)).toMatch(new RegExp(`^${I}\\.${code}(\\{|$)`));
  });

  it.each(OWN_NOTICE_CODES)('words the notice %s with its own key', (code) => {
    expect(noticeMessage({ code, params: { sheets: [] } }, CTX)).toMatch(new RegExp(`^${N}\\.${code}(\\{|$)`));
  });
});

describe('issueMessage parameters', () => {
  it('maps ragged_row to count and expected', () => {
    expect(issueMessage(issue({ code: 'ragged_row', params: { expected: 5, actual: 4 }, row: 3 }), CTX)).toBe(
      `${I}.ragged_row{"count":4,"expected":5}`
    );
  });

  it('maps the external id of duplicate_external_id and duplicate_reference to id', () => {
    expect(issueMessage(issue({ code: 'duplicate_external_id', params: { external_id: 'q-1' } }), CTX)).toBe(
      `${I}.duplicate_external_id{"id":"q-1"}`
    );
    expect(issueMessage(issue({ code: 'duplicate_reference', params: { external_id: 'el-1' } }), CTX)).toBe(
      `${I}.duplicate_reference{"id":"el-1"}`
    );
  });

  it('passes the id of unresolved_reference, duplicate_choice_id and unknown_choice_id', () => {
    for (const code of ['unresolved_reference', 'duplicate_choice_id', 'unknown_choice_id'] as const)
      expect(issueMessage(issue({ code, params: { id: '7' } }), CTX)).toBe(`${I}.${code}{"id":"7"}`);
  });

  it('passes the code of invalid_locale', () => {
    expect(issueMessage(issue({ code: 'invalid_locale', params: { locale: 'xx' } }), CTX)).toBe(
      `${I}.invalid_locale{"locale":"xx"}`
    );
  });

  it('passes the version of unsupported_version', () => {
    expect(issueMessage(issue({ code: 'unsupported_version', params: { version: '9' } }), CTX)).toBe(
      `${I}.unsupported_version{"version":"9"}`
    );
  });

  it('takes the key of unknown_key and forbidden_key from params, else from the path', () => {
    expect(issueMessage(issue({ code: 'forbidden_key', params: { key: 'project_id' } }), CTX)).toBe(
      `${I}.forbidden_key{"key":"project_id"}`
    );
    expect(issueMessage(issue({ code: 'unknown_key', path: ['extra'] }), CTX)).toBe(
      `adminApp.import.issue.atPath{"path":"extra","message":"${I}.unknown_key{\\"key\\":\\"extra\\"}"}`
    );
  });

  it('names the column of a header issue', () => {
    expect(issueMessage(issue({ code: 'missing_column', params: { column: 'external_id' } }), CTX)).toBe(
      `${I}.missing_column{"column":"external_id"}`
    );
    expect(issueMessage(issue({ code: 'duplicate_column', column: 'name.en' }), CTX)).toBe(
      `adminApp.import.issue.atColumn{"column":"name.en","message":"${I}.duplicate_column{\\"column\\":\\"name.en\\"}"}`
    );
  });

  it('passes the kind of cell_not_allowed_for_kind as its code, for the message to select on', () => {
    expect(issueMessage(issue({ code: 'cell_not_allowed_for_kind', params: { kind: 'category' } }), CTX)).toBe(
      `${I}.cell_not_allowed_for_kind{"kind":"category"}`
    );
    expect(issueMessage(issue({ code: 'cell_not_allowed_for_kind', params: { kind: 'question' } }), CTX)).toBe(
      `${I}.cell_not_allowed_for_kind{"kind":"question"}`
    );
  });

  it('passes the parameters of conflicting_value', () => {
    expect(
      issueMessage(
        issue({ code: 'conflicting_value', params: { column: 'a.b', cell: 'custom_data', path: 'a.b' } }),
        CTX
      )
    ).toBe(`${I}.conflicting_value{"column":"a.b","cell":"custom_data","path":"a.b"}`);
  });

  it.each(['not_ready', 'published_incomplete'])('words %s with the readiness reasons', (code) => {
    const message = issueMessage(
      issue({
        code,
        params: { reasons: [{ code: 'nameMissing', locales: ['fi', 'sv'] }] }
      } as unknown as InterchangeIssue),
      CTX
    );
    expect(message).toBe(
      `${I}.${code}{"reasons":"adminApp.questions.readiness.nameMissing{\\"languages\\":\\"Suomi and Svenska\\"}"}`
    );
  });

  it('gives the clear token as data', () => {
    expect(issueMessage(issue({ code: 'near_clear_token', params: {} }), CTX)).toBe(
      `${I}.near_clear_token{"token":"${INTERCHANGE_CLEAR_TOKEN}"}`
    );
    expect(
      noticeMessage({ code: 'emptyOverStored', params: { ref: { at: 'locale', field: 'info', locale: 'fi' } } }, CTX)
    ).toBe(
      `${N}.emptyOverStored{"field":"${C}.fieldLocale{\\"field\\":\\"adminApp.questions.fields.info\\",\\"language\\":\\"Suomi\\"}","token":"#CLEAR"}`
    );
  });

  it('names the field of a clear refusal from its column or path', () => {
    expect(issueMessage(issue({ code: 'clear_required', column: 'sort_order', row: 2 }), CTX)).toBe(
      `adminApp.import.issue.atColumn{"column":"sort_order","message":"${I}.clear_required{\\"field\\":\\"${C}.fields.sortOrder\\"}"}`
    );
    expect(issueMessage(issue({ code: 'clear_required', path: ['question_categories', 0, 'name'] }), CTX)).toContain(
      `${I}.clear_required{\\"field\\":\\"adminApp.questions.fields.name\\"}`
    );
    expect(issueMessage(issue({ code: 'clear_required', path: ['questions', 0, 'name'] }), CTX)).toContain(
      `${I}.clear_required{\\"field\\":\\"adminApp.questions.editor.fields.name\\"}`
    );
  });

  it('names a choice label column whose id contains a dot', () => {
    expect(issueMessage(issue({ code: 'clear_not_allowed', column: 'choices.a.b.label.fi', row: 2 }), CTX)).toContain(
      `${C}.choiceLabel{\\\\\\"choiceId\\\\\\":\\\\\\"a.b\\\\\\",\\\\\\"language\\\\\\":\\\\\\"Suomi\\\\\\"}`
    );
  });

  it('names the item of missing_external_id by its position', () => {
    expect(issueMessage(issue({ code: 'missing_external_id', path: ['questions', 2, 'external_id'] }), CTX)).toContain(
      `${I}.missing_external_id{\\"item\\":\\"adminApp.import.row.locationJson{\\\\\\"position\\\\\\":3,`
    );
  });
});

describe('issueMessage location', () => {
  it('prefixes the column of a table issue', () => {
    expect(issueMessage(issue({ code: 'invalid_number', row: 4, column: 'sort_order' }), CTX)).toBe(
      `adminApp.import.issue.atColumn{"column":"sort_order","message":"${I}.invalid_number"}`
    );
  });

  it('prefixes the 1-based dotted path of a JSON issue', () => {
    expect(issueMessage(issue({ code: 'invalid_type', path: ['questions', 0, 'choices', 2, 'label'] }), CTX)).toBe(
      `adminApp.import.issue.atPath{"path":"questions.1.choices.3.label","message":"${I}.invalid_type"}`
    );
  });

  it('gives the message alone without a column or a path', () => {
    expect(issueMessage(issue({ code: 'not_utf8' }), CTX)).toBe(`${I}.not_utf8`);
  });

  it('gives a table issue without a column no path prefix', () => {
    expect(issueMessage(issue({ code: 'unknown_kind', path: ['questions', 0], row: 2 }), CTX)).toBe(
      `${I}.unknown_kind`
    );
  });

  it('prefixes the column of a notice', () => {
    expect(
      noticeMessage({ code: 'decimalComma', column: 'sort_order', params: { value: '2,5', number: 2.5 } }, CTX)
    ).toBe(
      `adminApp.import.issue.atColumn{"column":"sort_order","message":"${N}.decimalComma{\\"value\\":\\"2,5\\",\\"number\\":2.5}"}`
    );
  });
});

describe('noticeMessage parameters', () => {
  function notice(value: ImportNotice): string {
    return noticeMessage(value, CTX);
  }

  it('passes the kind and status of draftIgnored as codes, for the message to select on', () => {
    expect(notice({ code: 'draftIgnored', params: { kind: 'question', status: 'draft' } })).toBe(
      `${N}.draftIgnored{"kind":"question","status":"draft"}`
    );
    expect(notice({ code: 'draftIgnored', params: { kind: 'category', status: 'published' } })).toBe(
      `${N}.draftIgnored{"kind":"category","status":"visible"}`
    );
  });

  it('passes when a newPublished question is seen as a code, with its category', () => {
    expect(notice({ code: 'newPublished', params: { whenClause: 'now' } })).toBe(
      `${N}.newPublished{"when":"now","category":""}`
    );
    expect(notice({ code: 'newPublished', params: { whenClause: 'category', category: 'c-1' } })).toBe(
      `${N}.newPublished{"when":"category","category":"c-1"}`
    );
  });

  it('names the unserved languages', () => {
    expect(notice({ code: 'unservedLocales', params: { languages: ['fi', 'sv'] } })).toBe(
      `${N}.unservedLocales{"languages":"Suomi and Svenska"}`
    );
  });

  it('names a stored language the project does not serve by the UI locale', () => {
    expect(notice({ code: 'storedUnservedLocales', params: { languages: ['da'] } })).toBe(
      'adminApp.collections.transfer.storedUnservedLocales{"languages":"Danish"}'
    );
    expect(
      noticeMessage({ code: 'unservedLocales', params: { languages: ['sv', 'da'] } }, { ...CTX, locale: 'fi' })
    ).toBe(`${N}.unservedLocales{"languages":"Svenska ja tanska"}`);
  });

  it('names a code with no display name by the code', () => {
    expect(notice({ code: 'storedUnservedLocales', params: { languages: ['not a code!'] } })).toBe(
      'adminApp.collections.transfer.storedUnservedLocales{"languages":"not a code!"}'
    );
  });

  it('joins the names of a language list in the UI locale', () => {
    expect(languageList(['fi', 'da'], CTX)).toBe('Suomi and Danish');
  });

  it('names and counts the sheets of skippedSheets', () => {
    expect(notice({ code: 'skippedSheets', params: { sheets: ['Notes'] } })).toBe(
      `${N}.skippedSheets{"count":1,"sheets":"Notes"}`
    );
    expect(notice({ code: 'skippedSheets', params: { sheets: ['Notes', 'Old'] } })).toBe(
      `${N}.skippedSheets{"count":2,"sheets":"Notes and Old"}`
    );
  });

  it('maps the external id of scientificId to id', () => {
    expect(notice({ code: 'scientificId', params: { external_id: '1.2E+15' } })).toBe(
      `${N}.scientificId{"id":"1.2E+15"}`
    );
  });

  it('passes the parameters of the other notices', () => {
    expect(notice({ code: 'autoCategory', params: { category: 'ecn', closest: 'econ' } })).toBe(
      `${N}.autoCategory{"category":"ecn","closest":"econ"}`
    );
    expect(notice({ code: 'digitsId', params: { id: '12', stored: '012' } })).toBe(
      `${N}.digitsId{"id":"12","stored":"012"}`
    );
    expect(notice({ code: 'categoryPublishes', params: { count: 3 } })).toBe(`${N}.categoryPublishes{"count":3}`);
    expect(notice({ code: 'sortOrderAppended', params: { category: 'c-1' } })).toBe(
      `${N}.sortOrderAppended{"category":"c-1"}`
    );
  });

  it('names the field of clearOnEmptyStored and gives the token', () => {
    expect(
      notice({ code: 'clearOnEmptyStored', params: { ref: { at: 'choiceLabel', choiceId: '2', locale: 'fi' } } })
    ).toBe(
      `${N}.clearOnEmptyStored{"field":"${C}.choiceLabel{\\"choiceId\\":\\"2\\",\\"language\\":\\"Suomi\\"}","token":"#CLEAR"}`
    );
  });
});

describe('sourceLocation', () => {
  it('names a table row by its row, and a JSON item by its 1-based position in its collection', () => {
    expect(sourceLocation({ row: 4, position: 2 }, 'question', CTX)).toBe('adminApp.import.row.locationTable{"row":4}');
    expect(sourceLocation({ row: 4, position: 2, place: { sheet: 'questions', row: 3 } }, 'question', CTX)).toBe(
      'adminApp.import.row.locationSheet{"sheet":"questions","row":3}'
    );
    expect(sourceLocation({ position: 2 }, 'category', CTX)).toBe(
      'adminApp.import.row.locationJson{"position":3,"collection":"adminApp.import.row.collectionCategories"}'
    );
  });
});

describe('refusedRowsMessage', () => {
  it('counts the refused categories and questions in their plural messages and gives each reason once', () => {
    const message = refusedRowsMessage(
      [
        { kind: 'category', code: 'missing_external_id' },
        { kind: 'question', code: 'missing_external_id' },
        { kind: 'question', code: 'unresolved_reference' }
      ],
      CTX
    );
    expect(message).toBe(
      `adminApp.import.export.refusedRows${JSON.stringify({
        items: new Intl.ListFormat('en', { type: 'conjunction' }).format([
          'adminApp.import.export.refusedCategories{"count":1}',
          'adminApp.import.export.refusedQuestions{"count":2}'
        ]),
        reason: `${I}.empty_external_id ${I}.unknown`
      })}`
    );
  });
});

describe('commitRefusalKey', () => {
  it('maps each reply code to its message', () => {
    expect(commitRefusalKey('stale')).toBe('adminApp.collections.transfer.stale');
    expect(commitRefusalKey('refusedAnswers')).toBe('adminApp.import.commit.refusedAnswers');
    expect(commitRefusalKey('refusedInvalid')).toBe('adminApp.import.commit.refusedInvalid');
    expect(commitRefusalKey('forbidden')).toBe('adminApp.collections.transfer.refusedForbidden');
    expect(commitRefusalKey('failed')).toBe('adminApp.import.commit.failed');
  });

  it('refuses a reply code it does not know', () => {
    expect(() => commitRefusalKey('nothing')).toThrow();
  });
});

describe('changeLabel', () => {
  it('names a localized change by its field and language', () => {
    expect(
      changeLabel(
        { ref: { at: 'locale', field: 'short_name', locale: 'fi' }, before: 'a', after: 'b' },
        { ...CTX, kind: 'question' }
      )
    ).toBe(`${C}.fieldLocale{"field":"adminApp.questions.fields.shortName","language":"Suomi"}`);
  });

  it('names the name field by the kind of item', () => {
    expect(
      changeLabel(
        { ref: { at: 'locale', field: 'name', locale: 'en' }, before: 'a', after: 'b' },
        { ...CTX, kind: 'question' }
      )
    ).toBe(`${C}.fieldLocale{"field":"adminApp.questions.editor.fields.name","language":"English"}`);
    expect(
      changeLabel(
        { ref: { at: 'locale', field: 'name', locale: 'en' }, before: 'a', after: 'b' },
        { ...CTX, kind: 'category' }
      )
    ).toBe(`${C}.fieldLocale{"field":"adminApp.questions.fields.name","language":"English"}`);
  });

  it('names a choice label, a choice value and the choice list', () => {
    expect(changeLabel({ ref: { at: 'choiceLabel', choiceId: '2', locale: 'sv' }, before: 'a', after: 'b' }, CTX)).toBe(
      `${C}.choiceLabel{"choiceId":"2","language":"Svenska"}`
    );
    expect(changeLabel({ ref: { at: 'choiceValue', choiceId: '2' }, before: 1, after: 2 }, CTX)).toBe(
      `${C}.choiceValue{"choiceId":"2"}`
    );
    expect(changeLabel({ ref: { at: 'choiceOrder' }, before: ['1', '2'], after: ['1', '2', '3'] }, CTX)).toBe(
      'adminApp.questions.editor.choices.legend'
    );
  });

  it('names a dotted path', () => {
    expect(
      changeLabel({ ref: { at: 'path', field: 'custom_data', path: ['vaa', 'weight'] }, before: 1, after: 2 }, CTX)
    ).toBe(`${C}.path{"field":"${C}.fields.customData","path":"vaa.weight"}`);
  });

  it('names the plain fields', () => {
    const labels = Object.fromEntries(
      [
        'type',
        'category',
        'category_type',
        'elections',
        'constituencies',
        'entity_type',
        'allow_open',
        'required',
        'sort_order',
        'color',
        'subtype',
        'election_rounds',
        'custom_data',
        'settings',
        'draft'
      ].map((field) => [field, changeLabel({ ref: { at: 'field', field }, before: 1, after: 2 }, CTX)])
    );
    expect(labels).toEqual({
      type: 'adminApp.questions.editor.fields.type',
      category: 'adminApp.questions.editor.fields.category',
      category_type: 'adminApp.questions.fields.categoryType',
      elections: 'adminApp.questions.fields.elections',
      constituencies: 'adminApp.questions.fields.constituencies',
      entity_type: 'adminApp.questions.fields.entityTypes',
      allow_open: 'adminApp.questions.editor.fields.allowOpen',
      required: 'adminApp.questions.editor.fields.required',
      sort_order: `${C}.fields.sortOrder`,
      color: `${C}.fields.color`,
      subtype: `${C}.fields.subtype`,
      election_rounds: `${C}.fields.electionRounds`,
      custom_data: `${C}.fields.customData`,
      settings: `${C}.fields.settings`,
      draft: `${C}.fields.draft`
    });
  });
});

describe('fileLine', () => {
  it('words a JSON and a CSV file', () => {
    expect(fileLine({ fileName: 'a.json', fileFormat: 'json', version: 1, rows: 4 }, CTX)).toBe(
      'adminApp.import.file.readJson{"fileName":"a.json","version":1}'
    );
    expect(fileLine({ fileName: 'a.csv', fileFormat: 'csv', separator: 'semicolon', rows: 3 }, CTX)).toBe(
      'adminApp.import.file.readCsv{"fileName":"a.csv","separator":"adminApp.import.file.separatorSemicolon","rows":3}'
    );
  });

  it('words an XLSX workbook with its rows', () => {
    expect(fileLine({ fileName: 'a.xlsx', fileFormat: 'xlsx', rows: 7 }, CTX)).toBe(
      'adminApp.import.file.readXlsx{"fileName":"a.xlsx","rows":7}'
    );
  });
});

describe('keys never come from the file', () => {
  it('words an unknown code with the fallback key and keeps values as parameters', () => {
    keys.length = 0;
    const hostile = '<img src=x onerror=alert(1)>';
    expect(issueMessage(issue({ code: hostile as never, params: { id: hostile } }), CTX)).toBe(`${I}.unknown`);
    noticeMessage({ code: 'digitsId', params: { id: hostile, stored: hostile } }, CTX);
    issueMessage(issue({ code: 'duplicate_external_id', params: { external_id: hostile }, column: hostile }), CTX);
    changeLabel({ ref: { at: 'field', field: hostile }, before: 1, after: 2 }, CTX);
    for (const key of keys) expect(key).toMatch(/^adminApp\.[A-Za-z_.]+$/);
  });
});
