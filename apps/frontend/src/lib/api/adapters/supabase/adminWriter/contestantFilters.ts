import type { ContestantAccountState, ContestantLastSignIn, ContestantUnanswered } from '@openvaa/app-shared';

/** The list's filters as the list query holds them. An absent filter does not narrow the list. */
export interface ContestantListFilters {
  state?: ContestantAccountState;
  lastSignIn?: ContestantLastSignIn;
  confirmed?: boolean;
  /** Whether the contestant has a nomination. */
  nominated?: boolean;
  /** Whether information the Contestant App requires of the contestant is missing. */
  infoMissing?: boolean;
  /** How many of the opinion questions the Contestant App asks the contestant are unanswered. */
  unanswered?: ContestantUnanswered;
  /** An election id. */
  election?: string;
  /** A constituency id. */
  constituency?: string;
  /** The id of the party a candidate is nominated by, itself or through a faction. */
  party?: string;
}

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
