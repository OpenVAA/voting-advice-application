import type { DeepPartial } from '../utils/mergeSettings';
import type { DynamicSettings } from './dynamicSettings.type';

/**
 * The URL search parameter that selects a test condition, as in `?testCondition=<name>`.
 */
export const TEST_CONDITION_PARAM = 'testCondition';

/**
 * The rule a test condition name obeys: 1 to 64 characters of `[A-Za-z0-9_-]`. It must equal the token rule of the analytics batch envelope, because the usage relay admits a condition name by that shape alone.
 */
export const TEST_CONDITION_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * A test condition's variant: a deep partial of the dynamic settings, merged over the page settings while the condition is active. It cannot set `testConditions` itself.
 */
export type TestConditionVariant = DeepPartial<Omit<DynamicSettings, 'testConditions'>>;

/**
 * A deployment's test conditions, keyed by condition name, see {@link TEST_CONDITION_NAME_PATTERN}.
 */
export type TestConditions = Record<string, TestConditionVariant>;

/**
 * Read the test condition a URL selects.
 * @param searchParams - The URL's search parameters.
 * @param conditions - The deployment's test conditions, if any.
 * @returns The first `testCondition` value when it names one of `conditions` by an own key and obeys {@link TEST_CONDITION_NAME_PATTERN}, else `undefined`.
 */
export function readTestConditionParam({
  searchParams,
  conditions
}: {
  searchParams: URLSearchParams;
  conditions?: TestConditions;
}): string | undefined {
  const name = searchParams.get(TEST_CONDITION_PARAM);
  if (!name || !conditions || !TEST_CONDITION_NAME_PATTERN.test(name)) return undefined;
  return Object.hasOwn(conditions, name) ? name : undefined;
}

/**
 * Look up the variant of a test condition.
 * @param conditions - The deployment's test conditions, if any.
 * @param name - The condition name, if any.
 * @returns The variant `name` denotes by an own key of `conditions`, else `undefined`.
 */
export function testConditionVariant({
  conditions,
  name
}: {
  conditions?: TestConditions;
  name?: string;
}): TestConditionVariant | undefined {
  if (name === undefined || !conditions || !Object.hasOwn(conditions, name)) return undefined;
  return conditions[name];
}
