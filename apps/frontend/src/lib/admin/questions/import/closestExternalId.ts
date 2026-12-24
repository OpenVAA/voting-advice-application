/**
 * The suggestion an import gives for a category external id that names no category: the closest existing id, when it is close enough to be a likely typo.
 */

/**
 * The fewest edits a suggestion may always be away, whatever the length of the id. A longer id may be a quarter of its length away.
 */
export const MAX_SUGGESTION_DISTANCE = 2;

/**
 * The existing external id closest to one that names nothing.
 *
 * Distance is the optimal string alignment distance (insertions, deletions, substitutions and adjacent transpositions, each one edit), ignoring letter case. A candidate equal to the target, letter case included, is never suggested.
 * @param target - The external id that names nothing.
 * @param candidates - The existing external ids, in the order a tie is resolved by.
 * @returns The closest candidate within `max(MAX_SUGGESTION_DISTANCE, ⌊target.length / 4⌋)` edits, the first of equally close ones; undefined when none is that close.
 */
export function closestExternalId(target: string, candidates: ReadonlyArray<string>): string | undefined {
  const limit = Math.max(MAX_SUGGESTION_DISTANCE, Math.floor(target.length / 4));
  const folded = target.toLowerCase();
  let best: string | undefined;
  let bestDistance = limit + 1;
  for (const candidate of candidates) {
    if (candidate === target) continue;
    const distance = osaDistance(folded, candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** The optimal string alignment distance of two texts, by UTF-16 code unit. */
function osaDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const columns = b.length + 1;
  const d: Array<Array<number>> = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: columns }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < columns; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
