# Phase 207: Portrait Caching and Election-Scale Load - Context

**Gathered:** 2026-12-05
**Status:** Ready for planning

<domain>
## Phase Boundary

This phase shows, by measurement on staging, that the stack serves the launch-day candidate rush, and makes the results page stop refetching portraits.

The agent work comes first:
- the portrait change, proven locally;
- the candidate load-test scripts, dry-run locally;
- the load model.

The operator's attended AWS/staging session 1 is at the end. It covers:
- the apply to staging;
- the header and egress measurement;
- the staging load run.

Session 2, a limit change and a re-run, happens only if a limit is below the expected peak.

Requirements: PERF-04, LOAD-05, LOAD-06. The ROADMAP's "Carried from Phase 202" (the served column walk) and "Carried from Phase 199" (the extra `__data.json` request per question move) are in scope.

</domain>

<decisions>
## Implementation Decisions

The operator chose not to discuss any area (2026-12-05). The decisions below are the agent's conservative defaults, except D-80, which carries an earlier recorded decision. The planner may refine them within their intent.

### Portraits (PERF-04)
- **D-80: serve renditions through Supabase's render endpoint, with no CloudFront in front of storage.** This was decided in phase 190.1.1 (plan 14, D-D4, `D4_DECISION=renditions`), with its measurements in the todo below.
  - `parseStoredImage` (`apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts`) fills `image.formats.thumbnail`, and its dark variant, with the render URL at the size `Avatar` shows. `url` stays the original, for the full-image link.
  - Uploads get a long immutable `cacheControl` in `supabaseDataWriter.ts`. Every upload goes to a fresh UUID path, so no object changes under its URL.
  - Existing objects keep the metadata they were uploaded with. No backfill, unless research shows a safe, reversible one.
  - The render endpoint depends on the hosted plan's image transformations. The research confirms it on staging's plan, and the cost line of the todo is recorded beside it.
- **D-81: proof.**
  - **Locally:** unit tests of the URL builder and the upload option, and a browser check that a second results-page load does not refetch the thumbnails.
  - **On staging (session 1):** response headers show a browser-cache or CDN hit, and the egress per voter journey is re-measured with the existing `infra/scripts/load-check.sh` against the 188-18 figure of about 30 MB.

### The load test (LOAD-05, LOAD-06)
- **D-82: tool.** k6, extending the existing `infra/scripts/load-check/` harness: its pinned image, its target refusals and its no-secrets rule.
  - A candidate journey is added: sign-in, profile save, and answer save at the autosave cadence of Phase 205, including Phase 199's extra `__data.json` per question move.
  - The harness's refusals stay: only staging or a local target, never a secret or service-role key, and no response bodies recorded.
  - Candidate credentials are synthetic test accounts made for the run.
- **D-83: the expected peak (assumed, to be confirmed by the operator at session 1).** 5,000 candidates. Launch-day burst: 20 % of them sign in within the first hour after the invitation mail, with a peak minute of 3× the hour's mean. Every signed-in candidate saves answers at the autosave cadence.
  - The steps are parameters, so a different peak changes arguments, not code.
  - The figures are recorded as assumptions next to the result.
- **D-84: the staging copy.** A separate project on the staging Supabase instance, seeded with 5,000 synthetic candidates and their accounts by a dev-seed template, and torn down after the run. Never production.
  - If the hosted project cannot hold a second project's seed safely, the research proposes the alternative, and the operator decides at the session.
- **D-85: recorded with each run:**
  - the stack's configuration: ECS task count and size, the Supabase plan and compute, the pool settings, and the build SHA;
  - the date;
  - the steps and the figure, in an evidence file.

  The documented command (success criterion 5) lives in `infra/scripts/load-check/README.md`, so the launch runbook (Phase 210) can call it.

### Folded todo
- **D-86: autosave follow-up save** (`2026-12-02-205-autosave-retry-after-leaving-the-entity.md`, `resolves_phase: 207`). Folded into this phase and fixed, with a unit regression test, because this phase owns the autosave write cadence in the load model.

### Operator sessions
- **D-87: session 1 is one sitting** covering, in order:
  1. the Terraform apply of the frontend change to staging (the change ships in the image; no CDN module change is needed);
  2. the header and egress check;
  3. the load run;
  4. Phase 202's served column walk on staging.

  The agent prepares a session script with each command and what to record.
- **D-88: session 2 and LOAD-06.** If a measured limit is below the D-83 peak, the mitigation is planned as a gap-closure round (`/gsd-plan-phase 207 --gaps`) from the session's findings, and session 2 re-runs the same test.
- **D-89: plan order.**
  1. Agent plans: renditions and cache control, the candidate journey and seed template, the autosave fix, the local dry runs and the session script.
  2. One checkpoint plan (`autonomous: false`) for session 1, which records the evidence.
  3. A conditional gap round for session 2.

### Claude's Discretion
- How the journey is recorded (from a trace, as `journey-from-trace.mjs` does, or written by hand), file names, and how plans are split within the order above.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 207: the goal, success criteria, operator sessions, and the carried items from 202 and 199.
- `.planning/workstreams/contestant-production/REQUIREMENTS.md`: PERF-04, LOAD-05, LOAD-06.

### Portraits
- `.planning/todos/pending/2026-11-19-check-whether-candidate-and-party-images-can-be-cached-or-served-via-a-cdn.md`: the renditions decision, its measured figures and the change to make.
- `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-14-storage-cache.md` and `190.1.1-14-storage-cache-measure.sh`: the measurement method.

### Load
- `infra/scripts/load-check.sh`, `infra/scripts/load-check/README.md`, `voter-journey.js`, `journey-from-trace.mjs`, `staging-journey.json`: the existing harness and its rules.
- The 188-18 load-check evidence (`evidence/188-18-load-check.md`, `188-18-load-summary.json`) in the deployment workstream: the baseline figures.
- The `infra/` tree and `infra/README.md`: the staging roots and the pipeline. Hosted Supabase settings are written only by `infra/modules/supabase` (CLAUDE.md § Deployment).

### Folded
- `.planning/todos/pending/2026-12-02-205-autosave-retry-after-leaving-the-entity.md`

### Carried
- Phase 202's `202-06-full-run.md` § "Not covered by the browser": the served column walk.
- Phase 199's 199-01 SUMMARY: the extra entity request per question move.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `infra/scripts/load-check.sh` and `load-check/`: k6 runner with staging guards, step capacity figure, journey files.
- `apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts` (`parseStoredImage`) and `Avatar`'s `format="thumbnail"`.
- `packages/dev-seed`: templates for synthetic candidates at scale.

### Established Patterns
- Staging targets need `--confirm-target`; no secret or service-role key ever reaches k6.
- Hosted settings change only through Terraform in `infra/modules/supabase`.

### Integration Points
- `supabaseDataWriter.ts` (upload `cacheControl`), `autosave.svelte.ts` and `answerStore.svelte.ts` (D-86).

</code_context>

<specifics>
## Specific Ideas

No specific requirements from the operator. The peak in D-83 is an assumption that the operator confirms at session 1.

</specifics>

<deferred>
## Deferred Ideas

None.

</deferred>

---

*Phase: 207-portrait-caching-and-election-scale-load*
*Context gathered: 2026-12-05*
