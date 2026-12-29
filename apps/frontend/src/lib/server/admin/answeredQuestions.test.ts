import { describe, expect, it, vi } from 'vitest';
import { answeredQuestionsOf } from './answeredQuestions';
import type { ImportPlanRow } from '#lib/admin/collections/import/importPlan.type.ts';
import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
import type * as I18n from '#lib/i18n/index.ts';

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  t: (key: string, params?: object) => key.split('editor.')[1] + (params ? JSON.stringify(params) : '')
}));

const COUNTS = { candidates: 3, organizations: 1 };
const RESCALED = { code: 'choiceValue', position: 2, id: 'b', from: 2, to: 5 } as const;

function row(confirm?: QuestionConfirmation): ImportPlanRow {
  return {
    kind: 'question',
    externalId: 'q',
    outcome: 'update',
    changes: [],
    issues: [],
    notices: [],
    names: {},
    confirm
  };
}

describe('answeredQuestionsOf', () => {
  it('warns of a new wording, which a program may make', () => {
    expect(answeredQuestionsOf([row({ changes: [], wording: ['name'], counts: COUNTS })])).toEqual([
      {
        kind: 'question',
        external_id: 'q',
        personOnly: false,
        warnings: ['confirm.counts{"candidates":3,"parties":1}', 'changes.questionText', 'confirm.consequence']
      }
    ]);
  });

  it('leaves any other change of meaning to a person', () => {
    expect(answeredQuestionsOf([row({ changes: [RESCALED], wording: ['name'], counts: null })])).toEqual([
      {
        kind: 'question',
        external_id: 'q',
        personOnly: true,
        warnings: [
          'confirm.countsUnknown',
          'changes.questionText',
          'changes.choiceValue{"position":2,"from":2,"to":5}',
          'confirm.consequence'
        ]
      }
    ]);
  });

  it('names a category whose type changes', () => {
    const changes = [{ code: 'categoryType', from: 'opinion', to: 'info' } as const];
    const category = { ...row({ changes, wording: [], counts: COUNTS }), kind: 'category', externalId: 'c' };
    expect(answeredQuestionsOf([category as ImportPlanRow])).toMatchObject([
      {
        kind: 'category',
        external_id: 'c',
        personOnly: true,
        warnings: [
          'confirm.categoryCounts{"total":4}',
          expect.stringContaining('changes.categoryType'),
          'confirm.consequence'
        ]
      }
    ]);
  });

  it('leaves out a row that needs no confirmation', () => {
    expect(answeredQuestionsOf([row()])).toEqual([]);
  });
});
