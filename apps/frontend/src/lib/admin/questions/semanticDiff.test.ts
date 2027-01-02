import { describe, expect, it } from 'vitest';
import { rowToFormModel } from './questionForm';
import {
  answersTogether,
  needsConfirmation,
  SEMANTIC_CHANGE_ORDER,
  semanticDiff,
  wordingChanges
} from './semanticDiff';
import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionFormModel } from './questionForm';
import type { CategoryType, SemanticChange, SemanticDiffInput } from './semanticDiff';

const LOCALES = ['en', 'sv'] as const;
const CATEGORY_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_CATEGORY_ID = '23232323-2323-4323-8323-232323232323';
const CONSTITUENCY_ID = '66666666-6666-4666-8666-666666666666';

function storedRow(overrides: Partial<AdminQuestionEditorRow> = {}): AdminQuestionEditorRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    external_id: 'question-abcdefghij',
    name: { en: 'Taxes', sv: 'Skatter' },
    short_name: { en: 'Tax', sv: 'Skatt' },
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: '2026-12-14T10:00:00.123456+00:00',
    category_id: CATEGORY_ID,
    type: 'text',
    choices: null,
    custom_data: null,
    allow_open: true,
    required: true,
    ...overrides
  };
}

/** A stored ordinal question with a numeric, a text and a plain-label choice. */
function storedOrdinal(): AdminQuestionEditorRow {
  return storedRow({
    type: 'singleChoiceOrdinal',
    choices: [
      { id: '1', label: { en: 'Disagree', sv: 'Av annan åsikt' }, normalizableValue: 1 },
      { id: 'b', label: { en: 'Neutral', sv: '' }, normalizableValue: 2 },
      { id: 'c', label: 'Agree', normalizableValue: 3 }
    ]
  });
}

/** The model of a stored row. */
function modelOf(stored: AdminQuestionEditorRow): QuestionFormModel {
  return rowToFormModel(stored, { locales: LOCALES });
}

function diff(
  stored: AdminQuestionEditorRow,
  edit: (model: QuestionFormModel) => void = () => undefined,
  categoryTypes: { stored?: CategoryType; target?: CategoryType } = {}
): Array<SemanticChange> {
  const model = modelOf(stored);
  edit(model);
  const input: SemanticDiffInput = {
    stored,
    storedCategoryType: categoryTypes.stored ?? 'opinion',
    model,
    targetCategoryType: categoryTypes.target ?? categoryTypes.stored ?? 'opinion',
    locales: LOCALES
  };
  return semanticDiff(input);
}

describe('semanticDiff', () => {
  it('finds nothing in an untouched form', () => {
    expect(diff(storedRow())).toEqual([]);
    expect(diff(storedOrdinal())).toEqual([]);
  });

  it('reports a type change once', () => {
    expect(diff(storedRow(), (model) => (model.type = 'number'))).toEqual([
      { code: 'type', from: 'text', to: 'number' }
    ]);
  });

  it('reports a type change out of a choice type as the type alone', () => {
    expect(
      diff(storedOrdinal(), (model) => {
        model.type = 'text';
        model.choices = [];
        model.settings = {};
      })
    ).toEqual([{ code: 'type', from: 'singleChoiceOrdinal', to: 'text' }]);
  });

  it('reports a move to a category of the other category type', () => {
    expect(
      diff(storedRow(), (model) => (model.category_id = OTHER_CATEGORY_ID), { stored: 'opinion', target: 'info' })
    ).toEqual([{ code: 'categoryType', from: 'opinion', to: 'info' }]);
  });

  it('finds nothing in a move to another category of the same type', () => {
    expect(
      diff(storedRow(), (model) => (model.category_id = OTHER_CATEGORY_ID), { stored: 'info', target: 'info' })
    ).toEqual([]);
  });

  it('reports a changed label in any locale with its 1-based position', () => {
    expect(diff(storedOrdinal(), (model) => (model.choices[0].label.sv = 'Oenig'))).toEqual([
      { code: 'choiceLabel', position: 1, id: '1', label: { en: 'Disagree', sv: 'Oenig' } }
    ]);
  });

  it('finds nothing when a label is filled in a locale whose stored text was empty', () => {
    expect(diff(storedOrdinal(), (model) => (model.choices[1].label.sv = 'Neutral'))).toEqual([]);
  });

  it('finds nothing when a label is filled in a locale the stored label lacks', () => {
    const stored = storedRow({
      type: 'singleChoiceOrdinal',
      choices: [
        { id: 'a', label: { en: 'No' }, normalizableValue: 1 },
        { id: 'b', label: { en: 'Yes' }, normalizableValue: 2 }
      ]
    });
    expect(diff(stored, (model) => (model.choices[0].label.sv = 'Nej'))).toEqual([]);
  });

  it('finds nothing when a label is filled in a locale whose stored text was whitespace only', () => {
    const stored = storedRow({
      type: 'singleChoiceOrdinal',
      choices: [
        { id: 'a', label: { en: 'No', sv: '  ' }, normalizableValue: 1 },
        { id: 'b', label: { en: 'Yes', sv: 'Ja' }, normalizableValue: 2 }
      ]
    });
    expect(diff(stored, (model) => (model.choices[0].label.sv = 'Nej'))).toEqual([]);
  });

  it('reads a plain-text stored label as the default locale', () => {
    expect(diff(storedOrdinal(), (model) => (model.choices[2].label.sv = 'Enig'))).toEqual([]);
    expect(diff(storedOrdinal(), (model) => (model.choices[2].label.en = 'Agree strongly'))).toEqual([
      { code: 'choiceLabel', position: 3, id: 'c', label: { en: 'Agree strongly', sv: '' } }
    ]);
  });

  it('reports a cleared label in any locale', () => {
    expect(diff(storedOrdinal(), (model) => (model.choices[0].label.sv = ''))).toEqual([
      { code: 'choiceLabel', position: 1, id: '1', label: { en: 'Disagree', sv: '' } }
    ]);
  });

  it('reports one change for a choice with one locale filled in and another changed', () => {
    expect(
      diff(storedOrdinal(), (model) => {
        model.choices[1].label.sv = 'Neutral';
        model.choices[1].label.en = 'Neither';
      })
    ).toEqual([{ code: 'choiceLabel', position: 2, id: 'b', label: { en: 'Neither', sv: 'Neutral' } }]);
  });

  it('reports an ordinal value change', () => {
    expect(diff(storedOrdinal(), (model) => (model.choices[1].value = '3'))).toEqual([
      { code: 'choiceValue', position: 2, id: 'b', from: 2, to: 3 }
    ]);
  });

  it('reports a removed choice by id and stored label, and the added choices as one count', () => {
    expect(
      diff(storedOrdinal(), (model) => {
        model.choices.splice(2, 1);
        model.choices.push(
          { key: 'n1', id: 'x', label: { en: 'New', sv: 'Ny' }, value: '4' },
          { key: 'n2', id: 'y', label: { en: 'Newer', sv: 'Nyare' }, value: '5' }
        );
      })
    ).toEqual([
      { code: 'choiceRemoved', id: 'c', label: 'Agree' },
      { code: 'choiceAdded', count: 2 }
    ]);
  });

  it('finds nothing when choices only move: no id or value changes (EDIT-02)', () => {
    expect(diff(storedOrdinal(), (model) => model.choices.reverse())).toEqual([]);
    const moved = modelOf(storedOrdinal());
    moved.choices.reverse();
    expect(moved.choices.map(({ id, value }) => ({ id, value }))).toEqual([
      { id: 'c', value: '3' },
      { id: 'b', value: '2' },
      { id: '1', value: '1' }
    ]);
  });

  it('gives a label change its position in the current order after a move', () => {
    expect(
      diff(storedOrdinal(), (model) => {
        model.choices.reverse();
        model.choices[2].label.en = 'Strongly disagree';
      })
    ).toEqual([
      { code: 'choiceLabel', position: 3, id: '1', label: { en: 'Strongly disagree', sv: 'Av annan åsikt' } }
    ]);
  });

  it('finds nothing in short names, added texts and flags', () => {
    expect(
      diff(storedRow({ custom_data: { longText: true, maxlength: 200 } }), (model) => {
        model.short_name.sv = 'Skattepolitik';
        model.info.en = 'About taxes';
        model.allowOpen = false;
        model.required = false;
        model.settings.longText = false;
        model.settings.maxlength = '500';
      })
    ).toEqual([]);
  });

  it('reports a changed number range', () => {
    const stored = storedRow({ type: 'number', custom_data: { min: 0, max: 10 } });
    expect(diff(stored, (model) => (model.settings.min = '1'))).toEqual([
      { code: 'bounds', type: 'number', keys: ['min'] }
    ]);
  });

  it('reports a changed multiple-choice limit, a multiple-text limit and a ranking limit', () => {
    const categorical = storedRow({
      type: 'multipleChoiceCategorical',
      choices: [
        { id: 'a', label: { en: 'A' } },
        { id: 'b', label: { en: 'B' } }
      ],
      custom_data: { maxSelections: 2 }
    });
    expect(diff(categorical, (model) => (model.settings.maxSelections = '1'))).toEqual([
      { code: 'bounds', type: 'multipleChoiceCategorical', keys: ['maxSelections'] }
    ]);
    const multipleText = storedRow({ type: 'multipleText', custom_data: null });
    expect(diff(multipleText, (model) => (model.settings.minItems = '2'))).toEqual([
      { code: 'bounds', type: 'multipleText', keys: ['minItems'] }
    ]);
    const ranking = storedRow({
      type: 'preferenceOrder',
      choices: [
        { id: 'a', label: { en: 'A' } },
        { id: 'b', label: { en: 'B' } }
      ],
      custom_data: { minSelections: 1, maxSelections: 2 }
    });
    expect(
      diff(ranking, (model) => {
        model.settings.minSelections = '2';
        model.settings.maxSelections = '';
      })
    ).toEqual([{ code: 'bounds', type: 'preferenceOrder', keys: ['minSelections', 'maxSelections'] }]);
  });

  it('compares scope as sets with no selection the same as all', () => {
    expect(diff(storedRow({ election_ids: null }), (model) => (model.election_ids = null))).toEqual([]);
    expect(diff(storedRow({ election_ids: [] }), (model) => (model.election_ids = null))).toEqual([]);
    expect(diff(storedRow({ election_ids: ['a', 'b'] }), (model) => (model.election_ids = ['b', 'a']))).toEqual([]);
    expect(diff(storedRow(), (model) => (model.constituency_ids = [CONSTITUENCY_ID]))).toEqual([
      { code: 'scope', parts: ['constituencies'] }
    ]);
    expect(
      diff(storedRow({ entity_type: ['candidate', 'organization'] }), (model) => (model.entity_type = ['candidate']))
    ).toEqual([{ code: 'scope', parts: ['entityTypes'] }]);
  });

  it('lists several changes in SEMANTIC_CHANGE_ORDER', () => {
    const changes = diff(
      storedOrdinal(),
      (model) => {
        model.election_ids = ['e1'];
        model.choices.push({ key: 'n1', id: 'x', label: { en: 'New', sv: 'Ny' }, value: '4' });
        model.choices[0].value = '0';
        model.choices[1].label.en = 'Neither';
        model.type = 'singleChoiceCategorical';
      },
      { stored: 'opinion', target: 'info' }
    );
    expect(changes.map((change) => change.code)).toEqual([
      'type',
      'categoryType',
      'choiceLabel',
      'choiceAdded',
      'scope'
    ]);
    expect(SEMANTIC_CHANGE_ORDER).toEqual([
      'type',
      'categoryType',
      'choiceLabel',
      'choiceValue',
      'choiceRemoved',
      'choiceAdded',
      'bounds',
      'scope'
    ]);
  });
});

describe('wordingChanges', () => {
  function reworded(edit: (model: QuestionFormModel) => void) {
    const stored = storedRow({ info: { en: 'Background' } });
    const model = modelOf(stored);
    edit(model);
    return wordingChanges(stored, model, LOCALES);
  }

  it('finds a new or cleared text of the question and of its background, which is no semantic change', () => {
    function edit(model: QuestionFormModel): void {
      model.name.sv = 'Avgifter';
      model.info.en = '';
    }
    expect(reworded(edit)).toEqual(['name', 'info']);
    expect(diff(storedRow({ info: { en: 'Background' } }), edit)).toEqual([]);
  });

  it('finds nothing in an added translation or a new short name', () => {
    expect(reworded((model) => void (model.info.sv = 'Bakgrund'))).toEqual([]);
    expect(reworded((model) => void (model.short_name.en = 'Fees'))).toEqual([]);
  });
});

describe('needsConfirmation', () => {
  const change: SemanticChange = { code: 'choiceAdded', count: 1 };

  it('asks only for a semantic change or a new wording of a question that has or may have answers', () => {
    expect(needsConfirmation({ changes: [], wording: [] }, null)).toBe(false);
    expect(needsConfirmation({ changes: [], wording: [] }, 3)).toBe(false);
    expect(needsConfirmation({ changes: [change], wording: ['name'] }, 0)).toBe(false);
    expect(needsConfirmation({ changes: [change], wording: [] }, null)).toBe(true);
    expect(needsConfirmation({ changes: [], wording: ['info'] }, 3)).toBe(true);
  });
});

describe('answersTogether', () => {
  it('sums the answers, and is not known while those of one question are not', () => {
    const own = { candidates: 2, organizations: 1 };
    expect(answersTogether([])).toEqual({ candidates: 0, organizations: 0 });
    expect(answersTogether([own, { candidates: 4, organizations: 0 }])).toEqual({ candidates: 6, organizations: 1 });
    expect(answersTogether([own, null, own])).toBeNull();
  });
});
