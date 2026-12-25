import { PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
import type { OfficialListChange, OfficialListData, PersonalIdentifierKind } from '@openvaa/app-shared';

/** What a column of an official list can hold. A person's name is in one column, or in two. */
export const LIST_FIELDS = [
  ...PERSONAL_IDENTIFIER_KINDS,
  'external_id',
  'name',
  'first_name',
  'last_name',
  'constituency',
  'party',
  'symbol'
] as const;
export type ListField = (typeof LIST_FIELDS)[number];

/** What a row can be matched with a candidate by. */
export const LIST_CRITERIA = [
  ...PERSONAL_IDENTIFIER_KINDS,
  'external_id',
  'name',
  'constituency',
  'party',
  'symbol'
] as const;
export type ListCriterion = (typeof LIST_CRITERIA)[number];

/** Which column, by its place in the header, holds each field. A field left out is not in the list. */
export type ColumnMapping = Partial<Record<ListField, number>>;

/** A read file: its header and its data rows as text. */
export type ListTable = { header: Array<string>; rows: Array<Array<string>> };

/** One row of the list, as its mapped columns read. A blank cell is an empty string and a column that is not mapped is undefined. */
export type ListRow = {
  /** The row's place among the data rows, from 0. */
  index: number;
  name: string;
  /** The two parts of the name when the list has them apart. */
  parts?: { first_name: string; last_name: string };
  identifiers: Partial<Record<PersonalIdentifierKind, string>>;
  externalId?: string;
  constituency?: string;
  party?: string;
  symbol?: string;
};

/** The candidates each row's identifiers name, by kind and by the row's place. */
export type IdentifierMatches = Partial<Record<PersonalIdentifierKind, ReadonlyMap<number, ReadonlyArray<string>>>>;

/** What an administrator chose for a row: the candidate it is of, or a new one. */
export type RowChoice = { candidateId: string } | 'create';

/** The constituency or party an administrator chose for a text of the list that names none, by the text's `textKey`. An empty id is no party. */
export type ValueChoices = { constituency: Readonly<Record<string, string>>; party: Readonly<Record<string, string>> };

/**
 * What the comparison says of a row:
 * - `published`: a nomination equal to the row is public, and so is everything it stands under;
 * - `confirmable`: one is stored, and it, the candidate or their party is not confirmed;
 * - `differs`: the candidate's nomination differs from the row;
 * - `not_nominated`: the candidate has no such nomination in the project;
 * - `choose`: nobody is matched exactly and there are likely candidates;
 * - `unknown`: nobody is like the row's person;
 * - `unknown_value`: the row's constituency or party is not in the project;
 * - `duplicate`: another row is of the same candidate.
 */
export const ROW_STATUSES = [
  'choose',
  'unknown',
  'unknown_value',
  'duplicate',
  'differs',
  'not_nominated',
  'confirmable',
  'published'
] as const;
export type RowStatus = (typeof ROW_STATUSES)[number];

export type RowDifference = 'constituency' | 'party' | 'symbol';

/** A likely candidate for a row. */
export type Suggestion = {
  candidateId: string;
  /** Whether the candidate agrees with the row on the name and on everything else the list is matched by. */
  strong: boolean;
};

export type StoredCandidate = OfficialListData['candidates'][number];
export type StoredNomination = OfficialListData['nominations'][number];

/** What the row says the nomination is. A member is undefined where the list has no such column. */
export type RowTarget = {
  constituencyId: string;
  organizationId: string | null | undefined;
  symbol: string | undefined;
};

export type ComparedRow = {
  row: ListRow;
  status: RowStatus;
  candidate?: StoredCandidate;
  nomination?: StoredNomination;
  target?: RowTarget;
  differences: Array<RowDifference>;
  suggestions: Array<Suggestion>;
  /** The fields whose text is not in the project. */
  unknownValues: Array<ValueField>;
  /** Whether the matched candidate's name shares no word with the row's. */
  otherName: boolean;
  /** Whether the row is to become a new candidate. */
  create: boolean;
};

export type ListComparison = {
  rows: Array<ComparedRow>;
  /** The stored nominations no row is of, but for those of likely candidates of a row nobody is chosen for yet. */
  absent: Array<{ nomination: StoredNomination; candidate: StoredCandidate }>;
  /** The texts of the list whose constituency or party an administrator chooses. */
  valueTexts: Record<ValueField, Array<ValueText>>;
};

/** The fields of a row that name something of the project. */
export type ValueField = keyof ValueChoices;

/** A text of the list that names no constituency or party by itself. */
export type ValueText = {
  /** The text's `textKey`. */
  key: string;
  text: string;
  /** How many rows have the text. */
  count: number;
  /** What was chosen for it: an id, or an empty string for no party. Undefined while nothing is. */
  chosen?: string;
};

export type { OfficialListChange, OfficialListData };
