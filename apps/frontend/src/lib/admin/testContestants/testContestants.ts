import { getCustomDataBounds } from '@openvaa/app-shared';
import {
  getDefaultSelectionBounds,
  getEffectiveSelectionBounds,
  QUESTION_TYPE,
  SINGLE_CHOICE_QUESTION_TYPE
} from '@openvaa/data';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { MultipleChoiceQuestionType, QuestionType } from '@openvaa/data';
import type {
  NewTestCandidate,
  NewTestContestants,
  NewTestOrganization,
  TestContest
} from '#lib/api/base/adminWriter/contestants.type.ts';

/** The most test contestants a project holds, as the database counts them. */
export const MAX_TEST_CONTESTANTS = 300;

/** The most parties one request adds. */
export const MAX_TEST_ORGANIZATIONS = 8;

/** The most candidates of each party that one request adds in one constituency. */
export const MAX_TEST_LIST_SIZE = 5;

/** How far a single test contestant is filled in. Each level holds those before it. */
export const TEST_LEVELS = ['name', 'info', 'nominations', 'most', 'all'] as const;

/** One of {@link TEST_LEVELS}. */
export type TestLevel = (typeof TEST_LEVELS)[number];

/** A question as far as an answer to it is invented. */
export type TestQuestion = {
  id: string;
  type: QuestionType;
  /** Whether it is basic information and not an opinion. */
  info: boolean;
  choices: ReadonlyArray<{ id: string }> | null;
  customData: Record<string, unknown> | null;
  /** The entity types that answer it; all when null or empty. */
  entityType: ReadonlyArray<string> | null;
};

/** What the invented contestants are drawn from. */
export type TestSource = {
  /** The project's contests, election by election. */
  elections: ReadonlyArray<{ id: string; constituencyIds: ReadonlyArray<string> }>;
  questions: ReadonlyArray<TestQuestion>;
  /** The texts that are stored, each in every language of the project unless it says otherwise. */
  texts: {
    organizationName: (letter: string) => Record<string, string>;
    organizationShortName: (letter: string) => Record<string, string>;
    /** The last names of candidates, words that mark a person as invented. A name is stored once, not by language. */
    lastNames: Array<string>;
    info: Record<string, string>;
    answer: Record<string, string>;
  };
  /** How many test parties the project holds already, so that new ones are named after them. */
  organizationsHeld: number;
  /** A number from 0 up to 1, as `Math.random`. */
  random: () => number;
};

/**
 * Parties, each nominated in every contest, and candidates of each in each constituency, until there is no more room.
 * @param source - What they are drawn from.
 * @param options - How many parties, how many candidates of each in one constituency, and how many contestants there is room for.
 */
export function manyTestContestants(
  source: TestSource,
  { organizations: count, listSize, room }: { organizations: number; listSize: number; room: number }
): NewTestContestants {
  const contests = contestsOf(source);
  const organizations = Array.from({ length: Math.min(count, room) }, (_, index) =>
    testOrganization(source, index, 'all', contests)
  );
  const candidates: Array<NewTestCandidate> = [];
  const candidateRoom = room - organizations.length;
  const lists = organizations.length > 0 ? organizations : [undefined];
  outer: for (const contest of contests) {
    for (const organization of lists) {
      for (let place = 0; place < listSize; place++) {
        if (candidates.length >= candidateRoom) break outer;
        candidates.push({
          ...testCandidate(source, 'all', [contest], organization?.answers),
          ...(organization ? { organization_key: organization.key } : {})
        });
      }
    }
  }
  return { organizations, candidates };
}

/**
 * One test contestant, filled in as far as the level says. A candidate stands in one constituency of each election, under the given test party when there is one; a party in every contest.
 * @param source - What it is drawn from.
 * @param options - The entity type, the level, and the stored test party a candidate stands under.
 */
export function oneTestContestant(
  source: TestSource,
  { entityType, level, organizationId }: { entityType: ServedEntityType; level: TestLevel; organizationId?: string }
): NewTestContestants {
  const nominated = TEST_LEVELS.indexOf(level) >= TEST_LEVELS.indexOf('nominations');
  if (entityType === 'organization') {
    return { organizations: [testOrganization(source, 0, level, nominated ? contestsOf(source) : [])], candidates: [] };
  }
  const contests = nominated
    ? source.elections.flatMap(({ id, constituencyIds }) =>
        constituencyIds.length > 0 ? [{ election_id: id, constituency_id: pick(source, constituencyIds) }] : []
      )
    : [];
  return {
    organizations: [],
    candidates: [
      { ...testCandidate(source, level, contests), ...(organizationId ? { organization_id: organizationId } : {}) }
    ]
  };
}

function contestsOf({ elections }: TestSource): Array<TestContest> {
  return elections.flatMap(({ id, constituencyIds }) =>
    constituencyIds.map((constituencyId) => ({ election_id: id, constituency_id: constituencyId }))
  );
}

function testOrganization(
  source: TestSource,
  index: number,
  level: TestLevel,
  contests: Array<TestContest>
): NewTestOrganization {
  const place = source.organizationsHeld + index;
  const letter = letterOf(place);
  return {
    key: `party-${place}`,
    name: source.texts.organizationName(letter),
    short_name: source.texts.organizationShortName(letter),
    color: { normal: COLORS[place % COLORS.length] },
    ...(level === 'name' ? {} : { info: source.texts.info }),
    answers: answersOf(source, 'organization', level),
    contests
  };
}

function testCandidate(
  source: TestSource,
  level: TestLevel,
  contests: Array<TestContest>,
  organizationAnswers?: Record<string, { value: unknown }>
): NewTestCandidate {
  return {
    first_name: pick(source, FIRST_NAMES),
    last_name: pick(source, source.texts.lastNames),
    ...(level === 'name' ? {} : { info: source.texts.info }),
    answers: answersOf(source, 'candidate', level, organizationAnswers),
    contests
  };
}

/** The answers of a contestant of an entity type at a level. A candidate of a party mostly answers a choice question as its party does. */
function answersOf(
  source: TestSource,
  entityType: ServedEntityType,
  level: TestLevel,
  organizationAnswers: Record<string, { value: unknown }> = {}
): Record<string, { value: unknown }> {
  if (level === 'name') return {};
  const answers: Record<string, { value: unknown }> = {};
  for (const question of source.questions) {
    if (question.entityType?.length && !question.entityType.includes(entityType)) continue;
    if (!question.info) {
      if (level === 'info' || level === 'nominations') continue;
      if (level === 'most' && source.random() >= MOST_SHARE) continue;
    }
    const organizationAnswer = organizationAnswers[question.id];
    const value =
      organizationAnswer && SINGLE_CHOICE.includes(question.type) && source.random() < 0.6
        ? organizationAnswer.value
        : answerTo(source, question);
    if (value !== undefined) answers[question.id] = { value };
  }
  return answers;
}

const SINGLE_CHOICE: ReadonlyArray<QuestionType> = Object.values(SINGLE_CHOICE_QUESTION_TYPE);

const FIRST_NAMES = ['Alex', 'Sam', 'Kim', 'Robin', 'Noa', 'Mika', 'Toni', 'Eli', 'Ari', 'Jo', 'Kai', 'Lumi'];
const COLORS = ['#1d6fb8', '#b8321d', '#2e8540', '#8a3ffc', '#b86e00', '#00797a', '#a8326e', '#4a5568'];

/** The share of opinion questions a contestant filled in to `most` answers. */
const MOST_SHARE = 0.7;

/** An answer the question's type, choices and limits admit, or none for a type that is not invented, such as an image. */
function answerTo(source: TestSource, { type, choices, customData }: TestQuestion): unknown {
  const ids = (choices ?? []).map(({ id }) => id);
  switch (type) {
    case QUESTION_TYPE.SingleChoiceOrdinal:
    case QUESTION_TYPE.SingleChoiceCategorical:
      return ids.length > 0 ? pick(source, ids) : undefined;
    case QUESTION_TYPE.MultipleChoiceCategorical: {
      if (ids.length === 0) return undefined;
      const { min, max } = selectionBoundsOf(type, ids.length, customData);
      return shuffled(source, ids).slice(0, countWithin(source, min, Math.min(max, min + 2)));
    }
    case QUESTION_TYPE.PreferenceOrder: {
      if (ids.length === 0) return undefined;
      const { min, max } = selectionBoundsOf(type, ids.length, customData);
      return shuffled(source, ids).slice(0, countWithin(source, min, max));
    }
    case QUESTION_TYPE.Boolean:
      return source.random() < 0.5;
    case QUESTION_TYPE.Number: {
      const { min = 0, max = min + 100 } = getCustomDataBounds(customData);
      return Math.round(min + source.random() * (Math.max(min, max) - min));
    }
    case QUESTION_TYPE.Date:
      return `${1950 + Math.floor(source.random() * 50)}-0${1 + Math.floor(source.random() * 9)}-1${Math.floor(source.random() * 10)}`;
    case QUESTION_TYPE.Text:
      return shortened(source.texts.answer, getCustomDataBounds(customData, { max: 'maxlength' }).max);
    case QUESTION_TYPE.MultipleText:
      return [source.texts.answer];
    default:
      return undefined;
  }
}

/** How many choices an answer selects at least and at most. A stored least number below 1 counts as 1. */
function selectionBoundsOf(
  type: MultipleChoiceQuestionType,
  choiceCount: number,
  customData: TestQuestion['customData']
): { min: number; max: number } {
  const { min, max } = getCustomDataBounds(customData, { min: 'minSelections', max: 'maxSelections' });
  return getEffectiveSelectionBounds(
    choiceCount,
    min === undefined ? undefined : Math.max(1, min),
    max,
    getDefaultSelectionBounds(type, choiceCount)
  );
}

/** A whole number from `min` to `max`, both included. */
function countWithin({ random }: TestSource, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function shortened(text: Record<string, string>, maxLength: number | undefined): Record<string, string> {
  if (maxLength === undefined) return text;
  return Object.fromEntries(
    Object.entries(text).map(([locale, value]) => [locale, value.slice(0, Math.max(0, maxLength))])
  );
}

function pick<TItem>({ random }: TestSource, items: ReadonlyArray<TItem>): TItem {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

function shuffled<TItem>({ random }: TestSource, items: ReadonlyArray<TItem>): Array<TItem> {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** A, B, … Z, then AA, AB and so on. */
function letterOf(place: number): string {
  const letter = String.fromCharCode(65 + (place % 26));
  return place < 26 ? letter : letterOf(Math.floor(place / 26) - 1) + letter;
}
