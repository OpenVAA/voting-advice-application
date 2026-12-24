/**
 * Test stub for `$app/server`.
 *
 * `getRequestEvent` throws, as the real one does outside a request. A test that needs a request in scope mocks the module with its own event.
 */
import type { RequestEvent } from '@sveltejs/kit';

/** No request is in scope in a unit test. */
export function getRequestEvent(): RequestEvent {
  throw new Error('Can only read the current request event inside functions invoked during `handle`');
}
