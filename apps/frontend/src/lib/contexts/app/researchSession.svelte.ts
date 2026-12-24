import { readTestConditionParam, testConditionVariant } from '@openvaa/app-shared';
import { ID_PATTERN } from '#lib/analytics/constants.ts';
import { sessionStorageState } from '../utils/persistedState.svelte';
import type { TestConditions } from '@openvaa/app-shared';

/**
 * The URL search parameter that carries a research tracking id, as in `?trackingId=<token>`.
 */
export const TRACKING_ID_PARAM = 'trackingId';

/** The `sessionStorage` key of the kept test condition name. */
const TEST_CONDITION_KEY = 'appContext-testCondition';

/** The `sessionStorage` key of the kept research tracking id. */
const TRACKING_ID_KEY = 'appContext-trackingId';

/**
 * The test condition and the research tracking id the tab keeps from the URLs it opened.
 */
export interface ResearchSession {
  /** The kept test condition's name when the deployment still defines it, else `undefined`. `undefined` until the first `applyParams`. A reactive read. */
  readonly testCondition: string | undefined;
  /** The kept research tracking id, else `undefined`. `undefined` until the first `applyParams`. A reactive read. */
  readonly trackingId: string | undefined;
  /**
   * Take the research parameters of a URL. A `testCondition` that names one of `conditions`, or a `trackingId` of 1 to 64 letters, digits, underscores or hyphens, replaces the kept value; any other value, or none, leaves it. `conditions` is kept, so that a kept name the deployment no longer defines reads as no condition.
   * @param input.searchParams - The URL's search parameters.
   * @param input.conditions - The deployment's test conditions, if any.
   */
  applyParams: (input: { searchParams: URLSearchParams; conditions?: TestConditions }) => void;
}

/**
 * Create the research session: the test condition (`?testCondition=`) and the research tracking id (`?trackingId=`) a tab keeps in `sessionStorage`, so that they survive navigation and reloads and end with the tab.
 *
 * A key is written only when a valid parameter arrives, never as a default, so a device that never opened such a link holds no research identifier.
 *
 * Both reads are `undefined` until the first `applyParams`, which runs after hydration: the server has no `sessionStorage`, and a hydrating render that read it would differ from the server's. A kept value that is not a token-shaped string reads as nothing.
 * @returns The research session.
 */
export function researchSession(): ResearchSession {
  const storedCondition = sessionStorageState<string | null>(TEST_CONDITION_KEY, null, { persistDefault: false });
  const storedTrackingId = sessionStorageState<string | null>(TRACKING_ID_KEY, null, { persistDefault: false });
  let applied = $state(false);
  let conditions = $state.raw<TestConditions | undefined>(undefined);

  return {
    get testCondition() {
      if (!applied) return undefined;
      const name = tokenOrUndefined(storedCondition.current);
      return testConditionVariant({ conditions, name }) === undefined ? undefined : name;
    },
    get trackingId() {
      if (!applied) return undefined;
      return tokenOrUndefined(storedTrackingId.current);
    },
    applyParams: ({ searchParams, conditions: given }) => {
      conditions = given;
      const name = readTestConditionParam({ searchParams, conditions: given });
      if (name !== undefined && name !== storedCondition.current) storedCondition.set(name);
      const trackingId = tokenOrUndefined(searchParams.get(TRACKING_ID_PARAM));
      if (trackingId !== undefined && trackingId !== storedTrackingId.current) storedTrackingId.set(trackingId);
      applied = true;
    }
  };
}

/**
 * @param value - A stored or received value of any shape.
 * @returns `value` when it is a string of 1 to 64 letters, digits, underscores or hyphens, else `undefined`.
 */
function tokenOrUndefined(value: unknown): string | undefined {
  return typeof value === 'string' && ID_PATTERN.test(value) ? value : undefined;
}
