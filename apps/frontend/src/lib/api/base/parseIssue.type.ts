/**
 * One part of a stored value that was refused, reduced to what is safe to log. The refused value is never carried.
 */
export type ParseIssue = {
  /** The dotted path of the refused member, or of the object that holds refused unknown keys. `''` at the root. */
  path: string;
  /** The names of the unknown keys, present only when unknown keys were refused. */
  keys?: Array<string>;
};
