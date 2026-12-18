/**
 * SvelteKit param matcher for the singular entity-type URL segment in `/results` (`et` for entity type, `Pl`/`Sg` for plural and singular). The short name keeps the 4-segment results route shape `/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]` readable in directory listings.
 *
 * Accept-set (American spelling):
 *   - `candidate`    → drawer-entity type = candidate
 *   - `organization` → drawer-entity type = organization
 *   - `alliance`     → drawer-entity type = alliance
 *
 * Invalid values → SvelteKit built-in 404, which is what keeps an attacker-supplied segment from reaching the page. Strict boolean-OR allowlist — no regex, no glob, no user-supplied predicate.
 *
 * The matcher's key in `src/params.ts` MUST equal the name used in the route brackets (e.g. `[[entity=etSg]]`).
 */
export function match(param: string): param is 'candidate' | 'organization' | 'alliance' {
  return param === 'candidate' || param === 'organization' || param === 'alliance';
}
