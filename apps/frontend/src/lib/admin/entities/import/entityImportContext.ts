import { getCustomDataBounds } from '@openvaa/app-shared';
import { DEFAULT_NOMINATION_SHAPE } from '@openvaa/data';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { NominationShape } from '@openvaa/data';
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

/** A question as an answer needs it. `draft`: itself, or its category. `min`, `max`: how many choices an answer takes. */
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

/**
 * The questions of a project by external id, from its categories and questions as interchange items.
 */
export function questionsByExternalId(
  categories: ReadonlyArray<ImportItem>,
  questions: ReadonlyArray<ImportItem>
): Record<string, ImportQuestion> {
  const drafts = new Set(categories.filter(({ draft }) => draft === true).map(({ external_id }) => external_id));
  return Object.fromEntries(
    questions.map((question) => [
      question.external_id as string,
      {
        type: question.type as string,
        choices: ((question.choices ?? []) as Array<{ id: unknown }>).map(({ id }) => String(id)),
        draft: question.draft === true || drafts.has(question.category as string),
        ...getCustomDataBounds(question.custom_data, { min: 'minSelections', max: 'maxSelections' })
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
