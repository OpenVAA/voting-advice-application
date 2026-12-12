/**
 * The address-bar pieces the Admin App's paged, searchable lists share: the page and the search a URL carries, the page count, a list's address and a GET form's parameters.
 */

/** The longest search text kept, in characters, after trimming. */
export const SEARCH_MAX_LENGTH = 200;

/** The highest page read; a higher one reads as this one. */
export const MAX_PAGE = 10000;

/**
 * Read the page from a URL parameter.
 * @param value - The parameter's value, or null when it is absent.
 * @returns The page: an integer written in decimal digits alone, from 1 up to {@link MAX_PAGE}; 1 for anything else.
 */
export function pageParam(value: string | null): number {
  if (value === null || !/^[0-9]+$/.test(value)) return 1;
  const page = Number(value);
  return page < 1 ? 1 : Math.min(page, MAX_PAGE);
}

/**
 * Read the search text from a URL parameter.
 * @param value - The parameter's value, or null when it is absent.
 * @returns The text trimmed and cut to {@link SEARCH_MAX_LENGTH} characters, or undefined when it is blank.
 */
export function searchParam(value: string | null): string | undefined {
  const search = (value ?? '').trim().slice(0, SEARCH_MAX_LENGTH).trim();
  return search === '' ? undefined : search;
}

/**
 * The number of pages a list of `total` rows fills.
 * @param total - The rows over every page.
 * @param pageSize - The rows on one page.
 * @returns The page count, at least 1, so an empty list is one empty page.
 */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * The address of a list from its path and a serialized query.
 * @param pathname - The list's path.
 * @param search - The search part with its leading `?`, which is `?` alone when every key is at its default.
 * @returns The path alone for a default query, else the path with the search part.
 */
export function listHref(pathname: string, search: string): string {
  return search === '?' ? pathname : `${pathname}${search}`;
}

/**
 * The text fields of a GET form as URL search parameters, in the form's order.
 * @param form - The form.
 * @returns The parameters; a file field is left out.
 */
export function searchParamsOf(form: HTMLFormElement): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (typeof value === 'string') params.append(key, value);
  return params;
}
