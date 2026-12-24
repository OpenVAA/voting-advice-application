import { ADMIN_PAGE_NAME_PATTERN, ADMIN_RESERVED_PAGE_NAMES } from '../../../../extensionContract.js';

/** {@link ADMIN_PAGE_NAME_PATTERN} compiled. */
const PAGE_NAME = new RegExp(ADMIN_PAGE_NAME_PATTERN);

/**
 * SvelteKit param matcher for the page segment of a downstream's Admin App page, `/admin/[<project>/]ext/<page>`.
 *
 * Accepts a name matching the downstream contract's page-name pattern that is not one of its reserved names, both read from `extensionContract.js`. It checks the form only: whether a page of that name is registered is the dispatcher's to decide, against a registry with no prototype, so a name such as `constructor` passes here and answers 404 there.
 *
 * Invalid values → SvelteKit built-in 404.
 *
 * The matcher's key in `src/params.ts` MUST equal the name used in the route brackets (`[extPage=extPage]`).
 */
export function match(param: string): boolean {
  return PAGE_NAME.test(param) && !ADMIN_RESERVED_PAGE_NAMES.includes(param);
}
