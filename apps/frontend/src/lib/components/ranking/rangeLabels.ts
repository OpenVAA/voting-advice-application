import type { RankingRangeLabels } from '@openvaa/app-shared';

/**
 * The range labels a ranking shows: each trimmed, and a blank one left out.
 * @param labels - The labels as the caller gives them.
 * @returns The labels to show.
 */
export function shownRangeLabels(labels?: RankingRangeLabels): RankingRangeLabels {
  const top = labels?.top?.trim();
  const bottom = labels?.bottom?.trim();
  return { ...(top ? { top } : undefined), ...(bottom ? { bottom } : undefined) };
}
