// Decided in D-08: the rollup keeps order.
/**
 * Rolls up the questions (TMPL-03).
 */
export function rollup(xs: Array<number>): number {
  // phase 157 measured this
  return xs.reduce((a, b) => a + b, 0);
}
