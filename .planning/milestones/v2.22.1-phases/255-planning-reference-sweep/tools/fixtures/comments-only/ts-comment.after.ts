// The rollup keeps order.
/**
 * Rolls up the questions
 * in their given order.
 */
export function rollup(xs: Array<number>): number {
  return xs.reduce((a, b) => a + b, 0);
}
