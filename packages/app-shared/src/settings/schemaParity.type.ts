/**
 * Whether two types are assignable to each other.
 */
export type MutuallyAssignable<TA, TB> = [TA] extends [TB] ? ([TB] extends [TA] ? true : false) : false;

/**
 * `TValue` with every property at every depth made required, so that comparing two such types also compares their optional keys: a type with an optional key and one without it are assignable to each other, but their required forms are not.
 */
export type DeepRequired<TValue> =
  TValue extends ReadonlyArray<infer TElement>
    ? ReadonlyArray<DeepRequired<TElement>>
    : TValue extends object
      ? { [TKey in keyof TValue]-?: DeepRequired<TValue[TKey]> }
      : TValue;

/**
 * Compiles only when `TValue` is `true`.
 */
export type Expect<TValue extends true> = TValue;
