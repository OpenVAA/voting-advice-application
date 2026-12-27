import { EXTENSION_NAME_PATTERN, EXTENSION_RESERVED_NAMES } from '../../../../extensionContract.js';

/** {@link EXTENSION_NAME_PATTERN} compiled. */
const SEGMENT_NAME = new RegExp(EXTENSION_NAME_PATTERN);

/**
 * SvelteKit param matcher for the name segment of a downstream's Admin App page, `/admin/[<project>/]ext/<page>`, and of its API endpoint, `/api/ext/<endpoint>`.
 *
 * Accepts a name matching the downstream contract's name pattern that is not one of its reserved names, both read from `extensionContract.js`. It checks the form only: whether a page or an endpoint of that name is registered is the dispatcher's to decide, against a registry with no prototype, so a name such as `constructor` passes here and answers 404 there.
 *
 * Invalid values → SvelteKit built-in 404.
 *
 * The matcher's key in `src/params.ts` MUST equal the name used in the route brackets (`[extPage=extPage]` and `[extEndpoint=extPage]`).
 */
export function match(param: string): boolean {
  return SEGMENT_NAME.test(param) && !EXTENSION_RESERVED_NAMES.includes(param);
}
