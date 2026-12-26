import { isFeatureAllowed, isPlainObject, PLAN_FEATURE_VALUES, PLAN_FEATURES } from '@openvaa/app-shared';
import type { PlanFeatureValue } from '@openvaa/app-shared';

/**
 * A stored value without what belongs to a feature the project may not use, as {@link PLAN_FEATURE_VALUES} lists it.
 * @param store - Which stored value it is.
 * @param stored - The value, validated or not. It is not changed.
 * @param allowed - The features the project may use, or null for every one.
 * @returns The value that applies.
 */
export function withinFeatures<TStored>(
  store: PlanFeatureValue['store'],
  stored: TStored,
  allowed: ReadonlyArray<string> | null
): TStored {
  if (allowed === null) return stored;
  return PLAN_FEATURES.filter((feature) => !isFeatureAllowed(allowed, feature))
    .flatMap((feature) => PLAN_FEATURE_VALUES[feature])
    .filter((value) => value.store === store)
    .reduce((value, { path, item }) => without(value, path, item) as TStored, stored);
}

/**
 * A copy of a value without what a path leads to.
 *
 * An object left empty stays, as a stored `{}` means the same as nothing stored.
 */
function without(value: unknown, path: ReadonlyArray<string>, item?: string): unknown {
  if (!path.length) return item !== undefined && Array.isArray(value) ? value.filter((v) => v !== item) : value;
  if (!isPlainObject(value)) return value;
  const [key, ...rest] = path;
  if (!rest.length && item === undefined)
    return Object.fromEntries(Object.entries(value).filter(([member]) => member !== key));
  return Object.fromEntries(
    Object.entries(value).map(([member, child]) => [
      member,
      key === '*' || member === key ? without(child, rest, item) : child
    ])
  );
}
