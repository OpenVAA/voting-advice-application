import { describe, expect, it, vi } from 'vitest';
import { answeredQuestionsOf } from './answeredQuestions';
import type { FieldChange } from '#lib/admin/collections/import/fieldChanges.ts';
import type { ImportPlanRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
import type * as I18n from '#lib/i18n/index.ts';

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  t: (key: string, params?: object) => key.split('editor.')[1] + (params ? JSON.stringify(params) : '')
}));

const COUNTS = { answered: { candidates: 3, organizations: 1 }, unanswered: { candidates: 0, organizations: 0 } };
const KEPT = 'confirm.consequence';

function change(field: string, before: unknown): FieldChange {
  return { ref: { at: 'locale', field, locale: 'en' }, before, after: 'New' };
}

function question(externalId: string, changes: Array<FieldChange>, more: Partial<ImportPlanRow> = {}): ImportPlanRow {
  return { kind: 'question', externalId, outcome: 'update', changes, issues: [], notices: [], names: {}, ...more };
}

describe('answeredQuestionsOf', () => {
  it('warns of a new wording with the answer counts, and asks for no confirmation', () => {
    expect(answeredQuestionsOf([question('answered', [change('name', 'Old')])], COUNTS)).toEqual([
      {
        external_id: 'answered',
        needsConfirmation: false,
        warnings: ['confirm.counts{"candidates":3,"parties":1}', KEPT]
      }
    ]);
  });

  it('lists what alters the meaning of the answers, as the Admin App words it', () => {
    const confirm = { changes: [{ code: 'choiceValue', position: 2, id: 'b', from: 2, to: 5 }], counts: null };
    expect(answeredQuestionsOf([question('answered', [], { confirm })], COUNTS)).toEqual([
      {
        external_id: 'answered',
        needsConfirmation: true,
        warnings: [expect.any(String), 'changes.choiceValue{"position":2,"from":2,"to":5}', KEPT]
      }
    ]);
  });

  it('warns when the answers could not be counted', () => {
    const [{ warnings }] = answeredQuestionsOf([question('uncounted', [change('info', 'Old')])], COUNTS);
    expect(warnings[0]).toBe('confirm.countsUnknown');
  });

  it.each([
    ['an unanswered question', question('unanswered', [change('name', 'Old')])],
    ['a translation added where there was none', question('answered', [change('name', undefined)])],
    ['a change of another field', question('answered', [change('short_name', 'Old')])],
    ['a new question', question('new', [change('name', 'Old')], { outcome: 'create' })],
    ['a row of another kind', question('answered', [change('name', 'Old')], { kind: 'candidate' })]
  ])('leaves out %s', (_, row) => {
    expect(answeredQuestionsOf([row], COUNTS)).toEqual([]);
  });
});
