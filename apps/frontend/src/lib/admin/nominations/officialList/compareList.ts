import { PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
import { textKey } from '#lib/utils/text/textKey.ts';
import { NameIndex } from './nameIndex';
import type { PersonalIdentifierKind } from '@openvaa/app-shared';
import type {
  ComparedRow,
  IdentifierMatches,
  ListComparison,
  ListCriterion,
  ListRow,
  OfficialListChange,
  OfficialListData,
  RowChoice,
  RowDifference,
  RowTarget,
  StoredCandidate,
  StoredNomination,
  Suggestion,
  ValueChoices,
  ValueField,
  ValueText
} from './officialList.type';

/**
 * The comparison of an official list with the project. Pure: nothing is read or written, and the same input gives the same answer.
 *
 * A row is matched with a candidate exactly when an identifier names one candidate alone: an identity code, another identifier or an external id by itself, a birth date only together with the name. Anything less, or an identifier whose holder has quite another name, gives likely candidates for a person to choose from. The one exception: a name alone also matches when exactly one likely candidate's published nomination equals the row, since nothing is left to write for it.
 */

/** How many likely candidates a row shows. */
const MAX_SUGGESTIONS = 5;

/** The identifiers that name a person by themselves. */
const UNIQUE_KINDS = ['identity_code', 'other'] as const;

export type CompareInput = {
  rows: ReadonlyArray<ListRow>;
  data: OfficialListData;
  matches: IdentifierMatches;
  /** The candidates without an identifier, by kind. Any other candidate a row's identifier does not name is somebody else. */
  unidentified: Partial<Record<PersonalIdentifierKind, ReadonlySet<string>>>;
  /** What the rows are matched by. */
  criteria: ReadonlyArray<ListCriterion>;
  /** What an administrator chose, by the row's place. */
  choices: Readonly<Record<number, RowChoice>>;
  valueChoices: ValueChoices;
};

type Resolved = Pick<ComparedRow, 'candidate' | 'suggestions' | 'otherName' | 'create'>;

/** Compare the list with the project. */
export function compareList(input: CompareInput): ListComparison {
  const { rows, data, choices, valueChoices } = input;
  const lookUps = {
    constituency: valueLookUp(data.constituencies, valueChoices.constituency, false),
    party: valueLookUp(data.organizations, valueChoices.party, !data.election.parent_required)
  };
  const valueTexts = { constituency: new Map<string, ValueText>(), party: new Map<string, ValueText>() };
  const nominationsOf = Map.groupBy(data.nominations, ({ candidate_id }) => candidate_id);
  const resolve = candidateResolver(input, nominationsOf);

  const compared = rows.map((row): ComparedRow => {
    const { target, unknownValues, found } = targetOf(row, data, lookUps);
    for (const field of ['constituency', 'party'] as const) {
      const value = found[field];
      if (value && (value.id === undefined || value.chosen))
        countText(valueTexts[field], row[field] ?? '', value.chosen ? value.id : undefined);
    }
    const resolved = resolve(row, target, choices[row.index]);
    return { row, target, unknownValues, differences: [], status: 'unknown', ...resolved };
  });

  const claimed = new Set<string>();
  const byCandidate = Map.groupBy(compared, ({ candidate }) => candidate?.id);
  for (const [candidateId, own] of byCandidate)
    if (candidateId) settleCandidate(own, nominationsOf.get(candidateId) ?? [], claimed);
  for (const row of byCandidate.get(undefined) ?? []) {
    // The person of another row is not this one's, unless the row has no name to say so.
    if (row.row.name) row.suggestions = row.suggestions.filter(({ candidateId }) => !byCandidate.has(candidateId));
    row.status = row.create
      ? row.unknownValues.length
        ? 'unknown_value'
        : 'not_nominated'
      : row.suggestions.length
        ? 'choose'
        : 'unknown';
  }

  const undecided = new Set(
    compared.flatMap(({ status, suggestions }) =>
      status === 'choose' ? suggestions.map(({ candidateId }) => candidateId) : []
    )
  );
  const candidates = new Map(data.candidates.map((candidate) => [candidate.id, candidate]));
  const absent = data.nominations.flatMap((nomination) => {
    const candidate = candidates.get(nomination.candidate_id);
    return candidate && !claimed.has(nomination.id) && !undecided.has(candidate.id) ? [{ nomination, candidate }] : [];
  });
  return {
    rows: compared,
    absent,
    valueTexts: {
      constituency: [...valueTexts.constituency.values()],
      party: [...valueTexts.party.values()]
    }
  };
}

/**
 * Give the rows of one candidate their statuses, and claim the nominations they are of. Rows equal to a stored nomination are settled first; of the rest, one alone is compared with what is left, and several contradict each other.
 */
function settleCandidate(
  own: Array<ComparedRow>,
  nominations: ReadonlyArray<StoredNomination>,
  claimed: Set<string>
): void {
  const rest: Array<ComparedRow> = [];
  for (const row of own) {
    const { target } = row;
    if (!target) {
      row.status = 'unknown_value';
      // What the row means is not known yet, so nothing of the candidate is called absent.
      for (const { id } of nominations) claimed.add(id);
      continue;
    }
    const equal = nominations.find((nomination) => !differencesOf(nomination, target).length);
    if (!equal) rest.push(row);
    else if (claimed.has(equal.id)) row.status = 'duplicate';
    else {
      claimed.add(equal.id);
      row.nomination = equal;
      row.status = equal.public ? 'published' : 'confirmable';
    }
  }
  if (rest.length > 1) {
    const [first] = rest;
    for (const row of rest) row.status = 'duplicate';
    // The same nomination twice is one row and its copies.
    if (rest.every(({ target }) => JSON.stringify(target) === JSON.stringify(first.target))) rest.length = 1;
    else for (const { id } of nominations) claimed.add(id);
  }
  if (rest.length !== 1) return;
  const [row] = rest;
  const [closest] = nominations
    .filter(({ id }) => !claimed.has(id))
    .map((nomination) => ({ nomination, differences: differencesOf(nomination, row.target!) }))
    .sort(
      (a, b) =>
        Number(a.differences.includes('constituency')) - Number(b.differences.includes('constituency')) ||
        a.differences.length - b.differences.length
    );
  if (!closest) {
    row.status = 'not_nominated';
    return;
  }
  claimed.add(closest.nomination.id);
  Object.assign(row, { status: 'differs', nomination: closest.nomination, differences: closest.differences });
}

/** In what a stored nomination differs from a row. A nomination that waits for a party that is not in the system has none yet. */
function differencesOf(nomination: StoredNomination, target: RowTarget): Array<RowDifference> {
  const differences: Array<RowDifference> = [];
  if (nomination.constituency_id !== target.constituencyId) differences.push('constituency');
  if (
    target.organizationId !== undefined &&
    (nomination.organization_id !== target.organizationId || (nomination.waiting && !nomination.organization_id))
  )
    differences.push('party');
  if (target.symbol !== undefined && textKey(nomination.election_symbol ?? '') !== textKey(target.symbol))
    differences.push('symbol');
  return differences;
}

/** What a text of the list names: an id, an empty one for no party or none, and whether an administrator chose it. */
type FoundValue = { id?: string; chosen?: boolean };
type LookUp = (text: string) => FoundValue;

/**
 * Find a constituency or party by any of its names or its external id, or as an administrator chose. A text that two have names none.
 * @param mayBeNone - Whether the choice of none counts.
 */
function valueLookUp(
  items: OfficialListData['organizations'],
  choices: Readonly<Record<string, string>>,
  mayBeNone: boolean
): LookUp {
  const known = new Set(items.map(({ id }) => id));
  const byKey = new Map<string, Set<string>>();
  for (const { id, name, short_name, external_id } of items)
    for (const text of [...Object.values(name ?? {}), ...Object.values(short_name ?? {}), external_id ?? '']) {
      const key = textKey(text);
      if (key) byKey.set(key, (byKey.get(key) ?? new Set()).add(id));
    }
  return (text) => {
    const key = textKey(text);
    const choice = Object.hasOwn(choices, key) ? choices[key] : undefined;
    if (choice !== undefined && (choice === '' ? mayBeNone : known.has(choice))) return { id: choice, chosen: true };
    const ids = byKey.get(key);
    return { id: ids?.size === 1 ? [...ids][0] : undefined };
  };
}

/** What the row says the nomination is, or the fields that name nothing in the project. */
function targetOf(
  row: ListRow,
  { constituencies, election }: OfficialListData,
  lookUps: Record<ValueField, LookUp>
): Pick<ComparedRow, 'target' | 'unknownValues'> & { found: Partial<Record<ValueField, FoundValue>> } {
  const constituency: FoundValue =
    row.constituency === undefined && constituencies.length === 1
      ? { id: constituencies[0].id }
      : lookUps.constituency(row.constituency ?? '');
  // A blank cell is no party, unless every nomination needs one.
  const party: FoundValue | undefined =
    row.party === undefined ? undefined : row.party || election.parent_required ? lookUps.party(row.party) : { id: '' };
  const found = { constituency, party };
  const unknownValues: ComparedRow['unknownValues'] = [];
  if (!constituency.id) unknownValues.push('constituency');
  if (party && party.id === undefined) unknownValues.push('party');
  if (!constituency.id || unknownValues.length) return { unknownValues, found };
  return {
    target: {
      constituencyId: constituency.id,
      organizationId: party?.id === '' ? null : party?.id,
      symbol: row.symbol || undefined
    },
    unknownValues,
    found
  };
}

/** The function that finds whom a row is of. */
function candidateResolver(
  { data, matches, unidentified, criteria }: CompareInput,
  nominationsOf: ReadonlyMap<string, ReadonlyArray<StoredNomination>>
): (row: ListRow, target: RowTarget | undefined, choice: RowChoice | undefined) => Resolved {
  const candidates = new Map(data.candidates.map((candidate) => [candidate.id, candidate]));
  const byExternalId = Map.groupBy(
    data.candidates.filter(({ external_id }) => external_id),
    ({ external_id }) => textKey(external_id!)
  );
  const uses = new Set(criteria);
  const names = new NameIndex(data.candidates.map((candidate) => ({ id: candidate.id, name: fullNameOf(candidate) })));

  /** Whether everything but the name that the list is matched by agrees with a stored nomination of the candidate. One without a nomination agrees with anything. */
  function agrees(candidateId: string, target: RowTarget | undefined): boolean {
    const stored = nominationsOf.get(candidateId);
    if (!stored?.length) return true;
    if (!target) return !uses.has('constituency') && !uses.has('party') && !uses.has('symbol');
    return stored.some((nomination) => !differencesOf(nomination, target).some((difference) => uses.has(difference)));
  }

  /** Whether an identifier of the row is another person's than the candidate's. */
  function contradicts(candidateId: string, { index, identifiers }: ListRow): boolean {
    return PERSONAL_IDENTIFIER_KINDS.some((kind) => {
      const without = unidentified[kind];
      if (!uses.has(kind) || !identifiers[kind] || !without) return false;
      return !without.has(candidateId) && !matches[kind]?.get(index)?.includes(candidateId);
    });
  }

  return (row, target, choice) => {
    const none = { suggestions: [], otherName: false, create: false };
    if (choice === 'create') return { ...none, create: true };
    const chosen = choice && candidates.get(choice.candidateId);
    if (chosen) return { ...none, candidate: chosen };

    const named = new Set<string>();
    for (const kind of UNIQUE_KINDS)
      if (uses.has(kind)) for (const id of matches[kind]?.get(row.index) ?? []) named.add(id);
    if (uses.has('external_id') && row.externalId)
      for (const { id } of byExternalId.get(textKey(row.externalId)) ?? []) named.add(id);

    const hits = names.find(row.name);
    const bornThen = uses.has('birth_date') ? (matches.birth_date?.get(row.index) ?? []) : [];
    if (!named.size) {
      const sameName = new Set(hits.filter(({ exact, contained }) => exact || contained).map(({ id }) => id));
      const born = bornThen.filter((id) => sameName.has(id));
      for (const id of born) named.add(id);
    }

    if (named.size === 1) {
      const [id] = named;
      const candidate = candidates.get(id);
      const otherName = row.name !== '' && !hits.some((hit) => hit.id === id && (hit.exact || hit.contained));
      if (candidate && (!row.name || names.shares(row.name, id))) return { ...none, candidate, otherName };
    }

    if (uses.has('name') && !named.size && target && target.organizationId !== undefined) {
      // Nothing is left to confirm for the one candidate whose published nomination is the row's.
      const published = hits.filter(
        ({ id, exact, contained }) =>
          (exact || contained || target.symbol) &&
          !contradicts(id, row) &&
          nominationsOf.get(id)?.some((nomination) => nomination.public && !differencesOf(nomination, target).length)
      );
      if (published.length === 1) return { ...none, candidate: candidates.get(published[0].id) };
    }

    const likely: Array<Suggestion & { rank: number }> = [
      ...new Set([...named, ...bornThen, ...(uses.has('name') ? hits.map(({ id }) => id) : [])])
    ].map((candidateId) => {
      const hit = hits.find(({ id }) => id === candidateId);
      const fits = agrees(candidateId, target);
      return {
        candidateId,
        strong: Boolean(hit?.exact) && fits && !named.size && !contradicts(candidateId, row),
        rank:
          (named.has(candidateId) ? 4 : 0) +
          (hit?.score ?? 0) * 2 +
          Number(bornThen.includes(candidateId)) +
          Number(fits) * 0.5
      };
    });
    const strong = likely.filter((suggestion) => suggestion.strong).length;
    return {
      ...none,
      suggestions: likely
        .sort((a, b) => b.rank - a.rank)
        .slice(0, MAX_SUGGESTIONS)
        // Two who fit equally well are for a person to tell apart.
        .map((suggestion) => ({ candidateId: suggestion.candidateId, strong: suggestion.strong && strong === 1 }))
    };
  };
}

/** A candidate's name in one text. */
export function fullNameOf({ first_name, last_name }: Pick<StoredCandidate, 'first_name' | 'last_name'>): string {
  return `${first_name ?? ''} ${last_name ?? ''}`.trim();
}

function countText(texts: Map<string, ValueText>, text: string, chosen: string | undefined): void {
  const key = textKey(text);
  const known = texts.get(key);
  if (known) known.count++;
  else texts.set(key, { key, text, count: 1, chosen });
}

/** The one candidate of a row that agrees with it on everything the list is matched by, for whom a person may accept many rows at once. */
export function strongSuggestionOf({ status, suggestions }: ComparedRow): string | undefined {
  return status === 'choose' ? suggestions.find(({ strong }) => strong)?.candidateId : undefined;
}

/** Whether a row's status offers a change of the project. */
export function isWritable(compared: ComparedRow): boolean {
  const { status, create, row } = compared;
  if (status === 'not_nominated') return !create || Boolean(row.name);
  if (waitsForParty(compared)) return false;
  return status === 'differs' || (status === 'confirmable' && !partyWaits(compared));
}

/** Whether the candidate has asked for a party that is not in the project, and the list says nothing of it. Such a nomination cannot be confirmed until the request is decided. */
export function waitsForParty({ nomination, target }: ComparedRow): boolean {
  return Boolean(nomination?.waiting && !nomination.organization_id && target?.organizationId === undefined);
}

/** Whether the party the candidate stays under has itself asked for an alliance that is not in the project. Its nomination cannot be confirmed until the request is decided, so the candidate's is not public before that. */
export function partyWaits({ nomination, differences }: ComparedRow): boolean {
  return Boolean(nomination?.waiting && nomination.organization_id && !differences.includes('party'));
}

/**
 * The change that makes the project agree with a row.
 * @returns The change, or undefined for a row that offers none.
 */
export function changeOf(compared: ComparedRow, electionId: string): OfficialListChange | undefined {
  const { status, row, candidate, nomination, target, create, differences } = compared;
  if (!isWritable(compared)) return undefined;
  if (status === 'confirmable' && nomination)
    return { action: 'confirm', id: nomination.id, version: nomination.updated_at };
  if (!target) return undefined;
  const organizationId = target.organizationId === undefined ? nomination?.organization_id : target.organizationId;
  const sameParent = nomination && !differences.includes('party');
  const written = {
    election_id: electionId,
    constituency_id: target.constituencyId,
    election_symbol: target.symbol ?? nomination?.election_symbol ?? null,
    parent: sameParent
      ? ({ kind: 'keep' } as const)
      : organizationId
        ? ({ kind: 'entity', entity_type: 'organization', entity_id: organizationId } as const)
        : ({ kind: 'none' } as const)
  };
  if (create) return { action: 'create', values: namePartsOf(row), nomination: written };
  if (!candidate) return undefined;
  return nomination
    ? {
        action: 'correct',
        entity_id: candidate.id,
        id: nomination.id,
        version: nomination.updated_at,
        nomination: written
      }
    : { action: 'add', entity_id: candidate.id, nomination: written };
}

/** The first and last name of a new candidate. One text is taken as last name first when a comma says so, else its last word is the last name. */
export function namePartsOf({ name, parts }: ListRow): { first_name: string; last_name: string } {
  if (parts) return parts;
  const [last, ...first] = name.split(',').map((part) => part.trim());
  if (first.length) return { first_name: first.join(' '), last_name: last };
  const words = name.split(/\s+/);
  return { first_name: words.slice(0, -1).join(' '), last_name: words.at(-1) ?? '' };
}
