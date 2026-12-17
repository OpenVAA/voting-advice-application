import * as variables from '$app/env/public';

/**
 * The public environment variables `src/env.ts` declares, as one record keyed by variable name.
 *
 * The modules that read them take this record rather than `$app/env/public` itself, so a unit test can replace it with `vi.mock` and a factory returning `{ env: { … } }`.
 */
export const env: { -readonly [K in keyof typeof variables]?: string } = { ...variables };
