/**
 * Template schema — latent block acceptance + rejection tests.
 *
 * Covers the RED gate for the `.extend({ latent: ... })` schema change:
 *   - Test 1: regression — `{}` still validates.
 *   - Test 2: `{ latent: {} }` accepted — nested block is optional.
 *   - Test 3: matching `dimensions` + `eigenvalues` length accepted.
 *   - Test 4: mismatched lengths rejected with `template.latent.eigenvalues: Expected length 2, got 1`.
 *   - Test 5: negative `noise` rejected (`.nonnegative()` enforcement).
 *   - Test 6 (.strict): typo `loading` (singular) surfaces in the error message — proves `.strict()` catches unknown keys. zod v4 emits `unrecognized_keys` issues with `path: []` relative to the offending object (`template.latent`) and names the keys inside the message, so the regex matches `template.latent: Unrecognized key: "loading"`.
 *   - Test 7: importing the `Ctx` type with `latent?: LatentHooks` compiles (smoke check — if the ctx extension drifts, this test file won't type-check).
 *
 * contract: pure I/O. No Supabase imports, no `createClient`, no `.rpc `.
 */

import { describe, expect, it } from 'vitest';
import { validateTemplate } from '../../src/template/schema';
// Smoke-check import — keeps `Ctx` + `LatentHooks` in the graph so drift at the ctx extension (latent?: LatentHooks) surfaces in the dev-seed typecheck.
import type { Ctx } from '../../src/ctx';
import type { LatentHooks } from '../../src/emitters/latent/latentTypes';

describe('template schema — latent block', () => {
  it('accepts an empty template (regression)', () => {
    expect(() => validateTemplate({})).not.toThrow();
    // ⚠ Scoped exception, N/A by construction.
    // This site declares NO field, so no declaration can be removed from the schema to make it fail; strictness cannot repair it and it is NOT counted among the four sites strictness makes failable. It is repaired instead by the round-trip form already in-tree at `tests/template.test.ts:24`, which asserts what comes BACK rather than only that nothing was thrown.
    expect(validateTemplate({})).toEqual({});
  });

  it('accepts empty latent block', () => {
    expect(() => validateTemplate({ latent: {} })).not.toThrow();
  });

  it('accepts matching dimensions + eigenvalues', () => {
    expect(() => validateTemplate({ latent: { dimensions: 3, eigenvalues: [1, 0.333, 0.111] } })).not.toThrow();
  });

  it('rejects mismatched dimensions/eigenvalues length', () => {
    expect(() => validateTemplate({ latent: { dimensions: 2, eigenvalues: [1] } })).toThrow(
      /template\.latent\.eigenvalues.*Expected length 2, got 1/
    );
  });

  it('rejects negative noise', () => {
    expect(() => validateTemplate({ latent: { noise: -1 } })).toThrow(/template\.latent\.noise/);
  });

  it('rejects unknown keys via .strict() (TMPL-09 typo-catching)', () => {
    // `loading` (singular) is a typo — `loadings` is the correct key. zod v4 emits `unrecognized_keys` with path `['latent']` (not `['latent','loading']`) and lists the offending key in the message body. The validator's formatter prefixes that as `template.latent: ...`, so the regex looks for `template.latent` followed by the unknown-key name in the same line.
    expect(() => validateTemplate({ latent: { loading: {} } })).toThrow(
      /template\.latent:.*Unrecognized key.*"loading"/
    );
  });

  it('Ctx.latent field compiles under the LatentHooks type', () => {
    // Compile-time-only smoke check: if the ctx extension or LatentHooks signatures drift, this type-narrow assignment stops compiling at `yarn workspace @openvaa/dev-seed typecheck` before we ever run vitest.
    function assertCtxExtension(ctx: Ctx): LatentHooks | undefined {
      return ctx.latent;
    }
    expect(assertCtxExtension).toBeTypeOf('function');
  });
});
