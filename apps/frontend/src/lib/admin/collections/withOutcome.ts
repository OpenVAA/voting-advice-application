/**
 * The address of a page that is to tell what was done, as `takeOutcome` reads it there.
 * @param href - The page's address, with or without a query.
 */
export function withOutcome(href: string, outcome: Outcome): string {
  return `${href}${href.includes('?') ? '&' : '?'}${outcome}`;
}

/** What a page can be opened after: each is the name of a parameter of its address. */
export const OUTCOMES = ['created', 'deleted', 'saved'] as const;

/** One of {@link OUTCOMES}. */
export type Outcome = (typeof OUTCOMES)[number];
