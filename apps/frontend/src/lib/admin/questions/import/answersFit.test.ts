import { describe, expect, it } from 'vitest';
import { answerFitChange, answerFitItems } from './answersFit';
import { allQuestionTypesDocument, storedSnapshot } from './fixtures/storedSnapshot';
import type { InterchangeQuestion, QuestionImportPatch, QuestionPatch } from '@openvaa/app-shared';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';

const LOCALES = ['en', 'fi'];
const { snapshot } = storedSnapshot(allQuestionTypesDocument(), { locales: LOCALES });
const ANSWERED: AnswerTotal = { candidates: 2, organizations: 1 };

/** The stored question with an external id. */
function stored(externalId: string): InterchangeQuestion {
  return snapshot.questions.find(({ item }) => item.external_id === externalId)!.item;
}

/** A patch of the given question items. */
function patchOf(...items: Array<QuestionPatch>): QuestionImportPatch {
  return {
    format_version: 1,
    question_categories: [],
    questions: items.map((item, position) => ({ item, source: { position, columns: {}, empty: [] }, paths: [] })),
    notices: []
  };
}

/** The ordinal question's choices with the first one removed. */
function fewerChoices() {
  return stored('fx-q-ordinal').choices!.slice(1);
}

describe('answerFitItems', () => {
  it('asks about an answered or uncounted question whose choices change, and not about an unanswered one', () => {
    const choices = fewerChoices();
    const patch = patchOf({ external_id: 'fx-q-ordinal', choices });
    expect(answerFitItems(patch, snapshot, { 'fx-q-ordinal': ANSWERED }, LOCALES)).toEqual([
      { external_id: 'fx-q-ordinal', choices }
    ]);
    expect(answerFitItems(patch, snapshot, { 'fx-q-ordinal': null }, LOCALES)).toHaveLength(1);
    expect(answerFitItems(patch, snapshot, {}, LOCALES)).toHaveLength(1);
    expect(answerFitItems(patch, snapshot, { 'fx-q-ordinal': { candidates: 0, organizations: 0 } }, LOCALES)).toEqual(
      []
    );
  });

  it('asks nothing for a change the fits check does not judge, or for a create', () => {
    const patch = patchOf(
      { external_id: 'fx-q-ordinal', name: { en: 'Renamed' } },
      { external_id: 'new-q', type: 'text', category: 'fx-cat-economy', name: { en: 'New', fi: 'Uusi' } }
    );
    expect(answerFitItems(patch, snapshot, { 'fx-q-ordinal': ANSWERED, 'new-q': ANSWERED }, LOCALES)).toEqual([]);
  });

  it('asks about a bounds change of an answered ranking question with its whole custom data', () => {
    const patch = patchOf({ external_id: 'fx-q-ranking', custom_data: { maxSelections: 2 } });
    expect(answerFitItems(patch, snapshot, { 'fx-q-ranking': ANSWERED }, LOCALES)).toEqual([
      { external_id: 'fx-q-ranking', custom_data: { minSelections: 1, maxSelections: 2 } }
    ]);
  });
});

describe('answerFitChange', () => {
  it('sends a changed type with its choices', () => {
    const before = stored('fx-q-ordinal');
    expect(answerFitChange(before, { ...before, type: 'singleChoiceCategorical' })).toEqual({
      external_id: 'fx-q-ordinal',
      type: 'singleChoiceCategorical'
    });
  });

  it('ignores a selection bound on a type that has none', () => {
    const before = stored('fx-q-number');
    expect(answerFitChange(before, { ...before, custom_data: { ...before.custom_data, maxSelections: 2 } })).toBeNull();
  });

  it('sends a removed value as null', () => {
    const before = stored('fx-q-multiple');
    expect(answerFitChange(before, { ...before, custom_data: undefined })).toEqual({
      external_id: 'fx-q-multiple',
      custom_data: null
    });
  });
});
