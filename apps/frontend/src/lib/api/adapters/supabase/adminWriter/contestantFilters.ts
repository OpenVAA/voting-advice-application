import type { ContestantListFilters } from '#lib/api/base/adminWriter/contestants.type.ts';

/**
 * The filters under the database's keys.
 * @param filters - The filters as the list query holds them.
 */
export function contestantFilterFields(filters: ContestantListFilters): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [FILTER_FIELDS[key as keyof ContestantListFilters], value])
  );
}

/**
 * The filters that stored ones under the database's keys are, for the address of the list they were made in.
 * @param fields - What {@link contestantFilterFields} answered.
 */
export function contestantFiltersOf(fields: Readonly<Record<string, unknown>>): ContestantListFilters {
  return Object.fromEntries(
    Object.entries(FILTER_FIELDS).flatMap(([key, field]) => (fields[field] == null ? [] : [[key, fields[field]]]))
  );
}

/** The database's key of each filter. */
const FILTER_FIELDS = {
  state: 'account_state',
  lastSignIn: 'last_sign_in',
  confirmed: 'confirmed',
  nominated: 'nominated',
  infoMissing: 'required_info_missing',
  unanswered: 'unanswered',
  election: 'election_id',
  constituency: 'constituency_id',
  party: 'organization_id'
} as const satisfies Record<keyof ContestantListFilters, string>;
