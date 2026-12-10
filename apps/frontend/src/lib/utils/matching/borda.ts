import type { Id } from '@openvaa/core';

/**
 * Aggregates rankings into one ranking by a bucket-average Borda count.
 * With `n` choices, a ranking of length `k` gives the choice at 0-based position `p` the score `n - 1 - p` and every choice it leaves unranked the mean of the remaining positions' scores, `(n - 1 - k) / 2`, so every ranking contributes the same total and counts equally.
 * The choices are sorted by their total score, highest first, ties broken by their order in `choiceIds`.
 * @param choiceIds - The ids of all the question's choices, in the question's order.
 * @param rankings - The rankings to aggregate, best first. Each must be ensured: its ids are unique and all among `choiceIds`.
 * @param maxLength - The length of the output. With the question's effective max, the output always satisfies the question's bounds.
 * @returns The first `maxLength` choice ids by total score.
 * @throws If `rankings` is empty.
 */
export function borda({
  choiceIds,
  rankings,
  maxLength
}: {
  choiceIds: ReadonlyArray<Id>;
  rankings: ReadonlyArray<ReadonlyArray<Id>>;
  maxLength: number;
}): Array<Id> {
  if (rankings.length === 0) throw new Error('Cannot calculate the Borda count of an empty list.');
  const n = choiceIds.length;
  const totals = new Map<Id, number>(choiceIds.map((id) => [id, 0]));
  for (const ranking of rankings) {
    const unrankedScore = (n - 1 - ranking.length) / 2;
    const scores = new Map<Id, number>(ranking.map((id, p) => [id, n - 1 - p]));
    for (const id of choiceIds) totals.set(id, totals.get(id)! + (scores.get(id) ?? unrankedScore));
  }
  return choiceIds
    .map((id, index) => ({ id, index, total: totals.get(id)! }))
    .sort((a, b) => b.total - a.total || a.index - b.index)
    .slice(0, maxLength)
    .map(({ id }) => id);
}
