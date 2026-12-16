/**
 * `defaultCentroids` — the built-in centroid sub-step default.
 *
 * Given `dims`, `eigenvalues`, and a list of organizations, produce one centroid vector per organization so the resulting positions are spread across the latent space — driving the visible organization clustering the latent-factor emitter is designed to produce. Called once per pipeline run by the `latentAnswerEmitter` closure and memoized in `SpaceBundle`.
 *
 * Pattern analog: `packages/dev-seed/src/emitters/answers.ts` — named-default export + file-local helpers (`extractChoiceIds` style). Compile-time contract assertion mirrors `_typecheckDefaultEmit` in `answers.ts`.
 *
 * ## Algorithm (farthest-point sampling)
 *
 * 1. Build a Gaussian-sampled candidate pool — `max(10*N, 50)` vectors. Each
 *    dimension `d` drawn from `N(0, sqrt(eigenvalues[d]))` so the eigenvalue decay shows up in raw samples: dominant axis has the widest spread, subsequent axes proportionally tighter. Pool size chosen so the greedy max-min step has enough diversity to actually spread out (`10*N` is a standard heuristic; `50` floor prevents tiny-N cases from collapsing to a handful of candidates).
 *
 * 2. Seed anchors from `tplCentroids` — supplied centroids are
 *    treated as fixed points already placed; the farthest-point loop picks the remaining slots such that each maximizes the minimum squared-Euclidean distance to everything currently placed (anchors + earlier picks).
 *
 * 3. The FIRST non-anchored slot takes `pool.shift()` — deterministic under a
 *    seeded faker (always the first pool element). This matters for the "all anchors missing" case, where no fixed point exists to measure against; popping the first draw gives a reproducible seed for the greedy step.
 *
 * 4. For every subsequent non-anchored slot, walk the pool and pick the
 *    candidate that maximizes `min(squaredDistance(candidate, placed_i))` across all already-placed centroids. Splice it out of the pool so it isn't picked again.
 *
 * ## Graceful `N=0` handling
 *
 * `N=0` returns `[]` immediately (no pool allocation, no division-by-zero). The other hazard on this path — NaN from `Math.log(0)` — is inherited from `gaussian.ts` via `boxMuller`, and the unit suite regression-guards it here over 100 seeds.
 *
 * ## Anchor copy semantics
 *
 * `centroids[i] = [...anchor]` — anchors are COPIED, not aliased. Mutating the returned centroid array must not leak into the caller's template anchor; the unit suite asserts that boundary.
 *
 * ## Anchor length guard
 *
 * Anchors whose length does not match `dims` are silently ignored — the slot falls through to farthest-point sampling instead. The zod schema accepts arbitrary-length arrays because per-organization length cannot be validated without reading `template.latent.dimensions`; this guard is the algorithm-layer defense.
 */

import { boxMuller } from './gaussian';
import type { Ctx } from '../../ctx';
import type { Centroids, LatentHooks } from './latentTypes';

/**
 * Build per-organization centroid vectors via farthest-point greedy max-min sampling.
 *
 * @param dims number of latent dimensions (matches `template.latent.dimensions`).
 * @param eigenvalues length-`dims` array of non-negative eigenvalues; dimension
 *   `d` is sampled from `N(0, sqrt(eigenvalues[d]))`.
 * @param organizations read-only list of organizations (`{ external_id }`) from
 *   `ctx.refs.organizations`. Output length matches this length.
 * @param ctx seeded `Ctx`; `ctx.faker` is the sole RNG source, so the output is deterministic for a seed.
 * @param tplCentroids optional anchor map keyed by organization `external_id` — when an
 *   organization is anchored, its centroid is the anchor verbatim (copied). Anchors with length ≠ `dims` are silently ignored.
 *
 * @returns `Centroids` — `Array<Array<number>>` of length `organizations.length`,
 *   each entry length `dims`. Never contains `NaN` or `Infinity` (inherits the `boxMuller` `Math.log(0)` clamp).
 */
export function defaultCentroids(
  dims: number,
  eigenvalues: Array<number>,
  organizations: ReadonlyArray<{ external_id: string }>,
  ctx: Ctx,
  tplCentroids?: Record<string, Array<number>>
): Centroids {
  const N = organizations.length;
  if (N === 0) return [];

  // Pool size: 10*N Gaussian-sampled candidates (min 50) — enough diversity for the greedy max-min step to actually spread out. Deterministic with seeded faker.
  const poolSize = Math.max(10 * N, 50);
  const pool: Array<Array<number>> = Array.from({ length: poolSize }, () =>
    // Sample each dim from N(0, sqrt(eigenvalue[d])) so the eigenvalue structure shows up in raw samples (dominant axis has the widest spread).
    Array.from({ length: dims }, (_, d) => boxMuller(ctx.faker, 0, Math.sqrt(eigenvalues[d] ?? 0)))
  );

  const centroids: Array<Array<number> | undefined> = new Array(N);

  // Seed anchors from template — fixed points the farthest-point step treats as already-placed. Wrong-length anchors are silently ignored and fall through to farthest-point sampling.
  for (let i = 0; i < N; i++) {
    const anchor = tplCentroids?.[organizations[i].external_id];
    if (anchor && anchor.length === dims) {
      centroids[i] = [...anchor]; // copy to prevent outside mutation
    }
  }

  // First non-anchored centroid: pop the first pool element (deterministic).
  const firstUnset = centroids.findIndex((c) => c === undefined);
  if (firstUnset >= 0) {
    centroids[firstUnset] = pool.shift()!;
  }

  // Greedy: for each remaining unset slot, pick pool element with the LARGEST minimum squared-Euclidean distance to already-placed centroids.
  for (let i = 0; i < N; i++) {
    if (centroids[i] !== undefined) continue;
    let bestIdx = 0;
    let bestMinDist = -Infinity;
    for (let p = 0; p < pool.length; p++) {
      let minDist = Infinity;
      for (const c of centroids) {
        if (!c) continue;
        minDist = Math.min(minDist, euclideanSq(pool[p], c));
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestIdx = p;
      }
    }
    centroids[i] = pool[bestIdx];
    pool.splice(bestIdx, 1);
  }

  // All slots now filled — narrow the type.
  return centroids as Centroids;
}

/**
 * Squared Euclidean distance between two equal-length vectors. File-local helper — not exported (mirrors `extractChoiceIds` visibility in `answers.ts`).
 * Squared (not sqrt'd) because the max-min loop only needs a monotonic ordering — skipping the sqrt saves `O(poolSize * N)` calls per run.
 */
function euclideanSq(a: Array<number>, b: Array<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return s;
}

// Compile-time assertion that `defaultCentroids` conforms to the `LatentHooks['centroids']` seam signature. If the signature drifts, TS reports here. Mirrors the `_typecheckDefaultEmit` pattern in `answers.ts`.
const _typecheckCentroids: NonNullable<LatentHooks['centroids']> = defaultCentroids;
void _typecheckCentroids;
