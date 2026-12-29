import type { ElectionData } from '@openvaa/data';

/**
 * The dates of the elections that the root layout's load answers, without those that have none. A failed read has none.
 */
export function electionDatesOf(
  elections: ReadonlyArray<Pick<ElectionData, 'date'>> | Error | undefined
): Array<string> {
  return Array.isArray(elections)
    ? elections.flatMap(({ date }: Pick<ElectionData, 'date'>) => (date ? [date] : []))
    : [];
}
