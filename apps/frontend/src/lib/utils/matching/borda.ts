import type { Id } from '@openvaa/core';

/**
 * Aggregates rankings into one partial ranking by a bucket-average Borda count.
 * With `n` choices, a ranking of length `k` gives the choice at 0-based position `p` the score `n - 1 - p` and every choice it leaves unranked the mean of the remaining positions' scores, `(n - 1 - k) / 2`, so every ranking contributes the same total and counts equally.
 * The result lists the choices by total score, highest first, and ends before the first choice that does not score strictly more than every choice below it, or no more than a choice no ranking ranks. Tied choices are thus left unranked instead of ordered arbitrarily, so the result asserts no preference the rankings do not support.
 * @param choiceIds - The ids of all the question's choices, in the question's order.
 * @param rankings - The rankings to aggregate, best first. Each must be ensured: its ids are unique and all among `choiceIds`.
 * @param maxLength - The most choices the result ranks.
 * @returns The choice ids of the partial ranking, possibly none.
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
  let unrankedTotal = 0;
  for (const ranking of rankings) {
    const unrankedScore = (n - 1 - ranking.length) / 2;
    unrankedTotal += unrankedScore;
    const scores = new Map<Id, number>(ranking.map((id, p) => [id, n - 1 - p]));
    for (const id of choiceIds) totals.set(id, totals.get(id)! + (scores.get(id) ?? unrankedScore));
  }
  const sorted = choiceIds.map((id) => ({ id, total: totals.get(id)! })).sort((a, b) => b.total - a.total);
  const result = new Array<Id>();
  for (const [k, { id, total }] of sorted.entries()) {
    if (k >= maxLength || total <= unrankedTotal || total === sorted[k + 1]?.total) break;
    result.push(id);
  }
  return result;
}
