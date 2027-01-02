import type {
  NewTestCandidate,
  NewTestContestants,
  NewTestOrganization,
  TestContest
} from '#lib/api/base/adminWriter/contestants.type.ts';

/** The most test contestants a project holds, as the database counts them. */
export const MAX_TEST_CONTESTANTS = 300;

/** The most parties one request adds, and the most candidates of each party in one constituency. */
export const MAX_TEST_PARTIES = 8;
export const MAX_TEST_LIST_SIZE = 5;

/** How far a single test contestant is filled in. Each level holds those before it. */
export const TEST_LEVELS = ['name', 'info', 'nominations', 'most', 'all'] as const;

/** One of {@link TEST_LEVELS}. */
export type TestLevel = (typeof TEST_LEVELS)[number];

/** The kinds of contestant that can be invented. */
export const TEST_KINDS = ['candidate', 'organization'] as const;

/** One of {@link TEST_KINDS}. */
export type TestKind = (typeof TEST_KINDS)[number];

/** A question as far as an answer to it is invented. */
export type TestQuestion = {
  id: string;
  type: string;
  /** Whether it is basic information and not an opinion. */
  info: boolean;
  choices: ReadonlyArray<{ id: string }> | null;
  customData: Record<string, unknown> | null;
  /** The kinds of contestant that answer it; all when null or empty. */
  entityType: ReadonlyArray<string> | null;
};

/** What the invented contestants are drawn from. */
export type TestSource = {
  /** The project's contests, election by election. */
  elections: ReadonlyArray<{ id: string; constituencyIds: ReadonlyArray<string> }>;
  questions: ReadonlyArray<TestQuestion>;
  /** The texts that are stored, each in every language of the project. */
  texts: {
    partyName: (letter: string) => Record<string, string>;
    partyShortName: (letter: string) => Record<string, string>;
    info: Record<string, string>;
    answer: Record<string, string>;
  };
  /** How many test parties the project holds already, so that new ones are named after them. */
  partiesHeld: number;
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
  { parties, listSize, room }: { parties: number; listSize: number; room: number }
): NewTestContestants {
  const contests = contestsOf(source);
  const organizations = Array.from({ length: Math.min(parties, room) }, (_, index) =>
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
          ...testCandidate(source, 'all', [contest], organization && opinions(organization)),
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
 * @param options - The kind, the level, and the stored test party a candidate stands under.
 */
export function oneTestContestant(
  source: TestSource,
  { kind, level, organizationId }: { kind: TestKind; level: TestLevel; organizationId?: string }
): NewTestContestants {
  const nominated = TEST_LEVELS.indexOf(level) >= TEST_LEVELS.indexOf('nominations');
  if (kind === 'organization') {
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
  const place = source.partiesHeld + index;
  const letter = letterOf(place);
  return {
    key: `party-${place}`,
    name: source.texts.partyName(letter),
    short_name: source.texts.partyShortName(letter),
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
  partyAnswers?: Record<string, { value: unknown }>
): NewTestCandidate {
  return {
    first_name: pick(source, FIRST_NAMES),
    last_name: pick(source, LAST_NAMES),
    ...(level === 'name' ? {} : { info: source.texts.info }),
    answers: answersOf(source, 'candidate', level, partyAnswers),
    contests
  };
}

/** The answers of a contestant of a kind at a level. A candidate of a party mostly answers a choice question as its party does. */
function answersOf(
  source: TestSource,
  kind: TestKind,
  level: TestLevel,
  partyAnswers: Record<string, { value: unknown }> = {}
): Record<string, { value: unknown }> {
  if (level === 'name') return {};
  const answers: Record<string, { value: unknown }> = {};
  for (const question of source.questions) {
    if (question.entityType?.length && !question.entityType.includes(kind)) continue;
    if (!question.info) {
      if (level === 'info' || level === 'nominations') continue;
      if (level === 'most' && source.random() >= MOST_SHARE) continue;
    }
    const party = partyAnswers[question.id];
    const value =
      party && SINGLE_CHOICE.includes(question.type) && source.random() < 0.6
        ? party.value
        : answerTo(source, question);
    if (value !== undefined) answers[question.id] = { value };
  }
  return answers;
}

const SINGLE_CHOICE = ['singleChoiceOrdinal', 'singleChoiceCategorical'];

const FIRST_NAMES = ['Alex', 'Sam', 'Kim', 'Robin', 'Noa', 'Mika', 'Toni', 'Eli', 'Ari', 'Jo', 'Kai', 'Lumi'];
const LAST_NAMES = ['Example', 'Sample', 'Tester', 'Trial', 'Demo', 'Pilot', 'Draft', 'Model', 'Pattern', 'Mock'];
const COLORS = ['#1d6fb8', '#b8321d', '#2e8540', '#8a3ffc', '#b86e00', '#00797a', '#a8326e', '#4a5568'];

/** The share of opinion questions a contestant filled in to `most` answers. */
const MOST_SHARE = 0.7;

/** An answer the question's type, choices and limits admit, or none for a type that is not invented, such as an image. */
function answerTo(source: TestSource, { type, choices, customData }: TestQuestion): unknown {
  const ids = (choices ?? []).map(({ id }) => id);
  function limit(key: string): number | undefined {
    return typeof customData?.[key] === 'number' ? (customData[key] as number) : undefined;
  }
  switch (type) {
    case 'singleChoiceOrdinal':
    case 'singleChoiceCategorical':
      return ids.length > 0 ? pick(source, ids) : undefined;
    case 'multipleChoiceCategorical': {
      if (ids.length === 0) return undefined;
      const most = Math.max(1, Math.min(ids.length, limit('maxSelections') ?? ids.length));
      const least = Math.min(most, Math.max(1, limit('minSelections') ?? 1));
      return shuffled(source, ids).slice(
        0,
        least + Math.floor(source.random() * (Math.min(most, least + 2) - least + 1))
      );
    }
    case 'preferenceOrder': {
      if (ids.length === 0) return undefined;
      return shuffled(source, ids).slice(0, Math.max(1, Math.min(ids.length, limit('maxSelections') ?? ids.length)));
    }
    case 'boolean':
      return source.random() < 0.5;
    case 'number': {
      const min = limit('min') ?? 0;
      const max = Math.max(min, limit('max') ?? min + 100);
      return Math.round(min + source.random() * (max - min));
    }
    case 'date':
      return `${1950 + Math.floor(source.random() * 50)}-0${1 + Math.floor(source.random() * 9)}-1${Math.floor(source.random() * 10)}`;
    case 'text':
      return shortened(source.texts.answer, limit('maxlength'));
    case 'multipleText':
      return [shortened(source.texts.answer, limit('maxlength'))];
    default:
      return undefined;
  }
}

function shortened(text: Record<string, string>, maxLength: number | undefined): Record<string, string> {
  if (maxLength === undefined) return text;
  return Object.fromEntries(
    Object.entries(text).map(([locale, value]) => [locale, value.slice(0, Math.max(0, maxLength))])
  );
}

function opinions(organization: NewTestOrganization): Record<string, { value: unknown }> {
  return organization.answers ?? {};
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
