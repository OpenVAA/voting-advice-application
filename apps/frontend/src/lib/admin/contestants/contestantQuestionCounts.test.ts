/**
 * The Contestant App's own rule for the questions a contestant is asked and has not answered, held to the counts the database makes for the Admin App's contestant list. The cases and their expected numbers are read from the pgTAP file that runs `private.contestant_question_counts` on them.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DataRoot } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { requiredInfoQuestionsOf, unansweredQuestionsOf } from '#lib/contestant/tasks/index.ts';
import { contestsOfNominations, rollUpQuestionCategories } from '#lib/contexts/utils/questionRollup.ts';
import type { EntityType } from '@openvaa/data';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

type Filters = {
  election_ids?: Array<string>;
  constituency_ids?: Array<string>;
  entity_type?: Array<EntityType>;
  election_rounds?: Array<number>;
};
type Cases = {
  elections: Array<string>;
  constituencies: Array<string>;
  categories: Array<Filters & { id: string; type: string; draft?: boolean }>;
  questions: Array<
    Filters & {
      id: string;
      category: string;
      type: string;
      draft?: boolean;
      required?: boolean;
      custom_data?: Record<string, unknown>;
    }
  >;
  entities: Array<{
    id: string;
    type: EntityType;
    nominations: Array<[string, string]>;
    answers: Record<string, unknown>;
    expect: { asked: number; unanswered: number; infoUnanswered: number } | null;
  }>;
};

const SQL = fileURLToPath(
  new URL('../../../../../supabase/supabase/tests/database/99j-contestant-question-counts.test.sql', import.meta.url)
);
const CASES: Cases = JSON.parse(readFileSync(SQL, 'utf8').split('$cases$')[1]);

const CHOICES = ['1', '2', '3'].map((id) => ({ id, label: id, normalizableValue: Number(id) }));

function filtersOf({ election_ids, constituency_ids, entity_type, election_rounds }: Filters) {
  return {
    electionIds: election_ids,
    constituencyIds: constituency_ids,
    entityType: entity_type,
    electionRounds: election_rounds
  };
}

/** The data as the Contestant App is served it, without the drafts. */
function dataRootOf({ elections, constituencies, categories, questions }: Cases): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(elections.map((id) => ({ id, name: id, constituencyGroupIds: ['group'] })));
  dataRoot.provideConstituencyData({
    groups: [{ id: 'group', constituencyIds: constituencies }],
    constituencies: constituencies.map((id) => ({ id, name: id }))
  });
  const served = categories.filter(({ draft }) => !draft);
  dataRoot.provideQuestionData({
    categories: served.map((category) => ({
      id: category.id,
      type: category.type,
      name: category.id,
      ...filtersOf(category)
    })),
    questions: questions
      .filter(({ draft, category }) => !draft && served.some(({ id }) => id === category))
      .map((question) => ({
        id: question.id,
        type: question.type,
        name: question.id,
        categoryId: question.category,
        required: question.required ?? false,
        customData: question.custom_data,
        ...question.custom_data,
        ...(/Choice|preferenceOrder/.test(question.type) && { choices: CHOICES }),
        ...filtersOf(question)
      }))
  } as DPDataType['questions']);
  return dataRoot;
}

describe('the questions a contestant has not answered', () => {
  const dataRoot = dataRootOf(CASES);

  it.each(CASES.entities.filter((entity) => entity.expect))(
    'are counted alike by the home page and the contestant list: $id',
    ({ type, nominations, answers, expect: expected }) => {
      const { elections, constituencies } = contestsOfNominations({
        dataRoot,
        nominations: nominations.map(([electionId, constituencyId]) => ({ electionId, constituencyId }))
      });
      const { infoQuestions, opinionQuestions } = rollUpQuestionCategories({
        dataRoot,
        elections,
        constituencies,
        entityType: type
      });
      const saved = Object.fromEntries(Object.entries(answers).map(([id, value]) => [id, { value }]));
      expect({
        asked: opinionQuestions.length,
        unanswered: unansweredQuestionsOf(opinionQuestions, saved, 'en').length,
        infoUnanswered: unansweredQuestionsOf(requiredInfoQuestionsOf(infoQuestions), saved, 'en').length
      }).toEqual(expected);
    }
  );
});
