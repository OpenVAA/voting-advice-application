import type { ActionResult } from '$app/forms';

/** Why a form action of the Admin App did not do what it was asked: the user may not do it, a posted field was refused, or anything else. */
export type ActionRefusal = 'forbidden' | 'invalid' | 'failed';

/**
 * Classify the result of a form action that did not succeed, by the statuses the actions' failures answer with.
 * @param result - The action's result.
 * @returns `forbidden` for a failure with the status 401 or 403, `invalid` for one with 400, and `failed` for any other result.
 */
export function actionRefusal(result: ActionResult): ActionRefusal {
  if (result.type !== 'failure') return 'failed';
  if (result.status === 401 || result.status === 403) return 'forbidden';
  return result.status === 400 ? 'invalid' : 'failed';
}
