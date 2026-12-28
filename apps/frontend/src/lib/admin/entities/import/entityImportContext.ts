import { draftQuestionIds, getCustomDataBounds } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE, QUESTION_TYPE } from '@openvaa/data';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { NominationShape, QuestionType } from '@openvaa/data';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { InvitationMode } from '#lib/admin/contestants/invitationModes.ts';

/**
 * What an import of entities reads besides the entities: the elections and questions its nominations and answers name, all by external id, and who can already be reached.
 */

/** An election as a nomination needs it. */
export type ImportElection = {
  shape: NominationShape;
  /** The external ids of its constituencies. */
  constituencies: ReadonlyArray<string>;
  /** The round it is at. */
  round: number;
};

/** A question as an answer needs it. `draft`: itself, or its category. `min`, `max`: the limits on an answer, which are the number itself, or how many characters, texts or choices it has. */
export type ImportQuestion = {
  type: string;
  choices: ReadonlyArray<string>;
  draft: boolean;
  min?: number;
  max?: number;
};

/** Who can already be reached and what the caller may do, which the server answers with the stored entities. */
export type EntityImportAccess = {
  /** The external ids of the contestants that have an account or an open invitation. */
  reached: Readonly<Record<ServedEntityType, ReadonlyArray<string>>>;
  /** The ways of inviting that the project allows. */
  modes: Readonly<Record<ServedEntityType, ReadonlyArray<InvitationMode>>>;
  /** What the caller may confirm. */
  mayConfirm: { entities: boolean; nominations: boolean };
};

/**
 * The elections of a project by external id, from its elections and constituency groups as interchange items.
 */
export function electionsByExternalId(
  elections: ReadonlyArray<ImportItem>,
  groups: ReadonlyArray<ImportItem>
): Record<string, ImportElection> {
  const members = new Map(groups.map((group) => [group.external_id, (group.constituencies ?? []) as Array<string>]));
  return Object.fromEntries(
    elections.map((election) => [
      election.external_id as string,
      {
        shape: (election.nomination_shape ?? DEFAULT_NOMINATION_SHAPE) as NominationShape,
        constituencies: [
          ...new Set(
            ((election.constituency_groups ?? []) as Array<string>).flatMap((group) => members.get(group) ?? [])
          )
        ],
        round: (election.current_round as number | undefined) ?? 1
      }
    ])
  );
}

/** The settings that hold an answer's limits, where they are not `min` and `max`. A text and a list have no least length: one may be stored before it is complete. */
const ANSWER_LIMIT_KEYS: Partial<Record<QuestionType, { min?: string; max?: string }>> = {
  [QUESTION_TYPE.Text]: { max: 'maxlength' },
  [QUESTION_TYPE.MultipleText]: { max: 'maxItems' },
  [QUESTION_TYPE.MultipleChoiceCategorical]: { min: 'minSelections', max: 'maxSelections' },
  [QUESTION_TYPE.PreferenceOrder]: { min: 'minSelections', max: 'maxSelections' }
};

/**
 * The questions of a project by external id, from its categories and questions as interchange items.
 */
export function questionsByExternalId(
  categories: ReadonlyArray<ImportItem>,
  questions: ReadonlyArray<ImportItem>
): Record<string, ImportQuestion> {
  const drafts = draftQuestionIds(categories, questions);
  return Object.fromEntries(
    questions.map((question) => [
      question.external_id as string,
      {
        type: question.type as string,
        choices: ((question.choices ?? []) as Array<{ id: unknown }>).map(({ id }) => String(id)),
        draft: drafts.has(question.external_id as string),
        ...getCustomDataBounds(question.custom_data, ANSWER_LIMIT_KEYS[question.type as QuestionType])
      }
    ])
  );
}

/** The context of an import of entities alone. */
export type EntityImportContext = EntityImportAccess & {
  elections: Readonly<Record<string, ImportElection>>;
  questions: Readonly<Record<string, ImportQuestion>>;
  /** The stored nominations of the entities that can be a parent, each as `nominationKey` gives it. */
  nominated: ReadonlyArray<string>;
  /** The external id of each stored faction's party, by the faction's. */
  parties: Readonly<Record<string, string>>;
};
