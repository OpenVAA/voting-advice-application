/** What the rows of elections and constituency groups say about the project's structure, as the Admin App's server reads them. */

/**
 * The ids a row's column of links holds.
 * @param value - The column's value.
 * @returns The ids, none for a value that is not a list.
 */
export function linkedIds(value: unknown): Array<string> {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

/**
 * The constituencies of each election: those of its constituency groups, each once.
 * @param elections - The elections, each with its groups.
 * @param groups - The constituency groups, each with its constituencies.
 * @returns The constituencies' ids by election.
 */
export function constituenciesByElection(
  elections: ReadonlyArray<{ id: string; constituency_group_ids?: unknown }>,
  groups: ReadonlyArray<{ id: string; constituency_ids?: unknown }>
): Map<string, Array<string>> {
  const members = new Map(groups.map((group) => [group.id, linkedIds(group.constituency_ids)]));
  return new Map(
    elections.map((election) => [
      election.id,
      [...new Set(linkedIds(election.constituency_group_ids).flatMap((group) => members.get(group) ?? []))]
    ])
  );
}
