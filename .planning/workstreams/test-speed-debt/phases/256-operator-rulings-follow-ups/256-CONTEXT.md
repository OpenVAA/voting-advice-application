# Phase 256: Operator Rulings Follow-ups - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning
**Source:** the operator's rulings of 2026-12-15, written into four todos, and the orchestrator's planning brief. No discuss-phase was run; the rulings below are locked.

<domain>
## Phase Boundary

Implement the four operator rulings of 2026-12-15, each already written up as a todo with its exact shape:

1. `.planning/todos/pending/2026-12-15-inlang-plugins-without-the-cdn.md`: the two inlang plugins become devDependencies of the frontend and `project.inlang/settings.json` points `modules` at them in `node_modules`, so a compile needs no CDN and Turbo's key covers the plugin code.
2. `.planning/todos/pending/2026-12-15-getlinktext-heuristic-without-suffix-list.md`: `getLinkText` drops `tldts` for a heuristic with a short in-code list of two-part suffixes, keeps `punycode`, and is imported eagerly again, so a link list is in the server-rendered HTML.
3. `.planning/todos/pending/2026-12-15-demo-election-name-derives-its-year.md`: the default template's election `name` and `short_name` take their year from `SEED_ELECTION_DATE`.
4. `.planning/todos/pending/2026-11-28-voter-app-embeddable.md`, § Operator ruling: a spike only, no product change. It measures what the Voter App keeps inside a third-party iframe and recommends iframe or script embedding. The todo stays `needs_decision: yes`.

End on one green full E2E run, `256-final`, judged against `255-final` (1034/1034 in 139 projects) with the summed deltas.

Base: `feat/test-speed-and-debt` at `ceaa24c27`. `origin/akita-ship-wip` is `d44345391`, an ancestor of the base. v2.22.1 is archived in `.planning/milestones/v2.22.1-*`; the code being changed was built by plans 254-05 (the Paraglide guard), 254-06 (`SEED_ELECTION_DATE`) and 254-08 (`getLinkText` through `tldts`, lazily loaded).
</domain>

<decisions>
## Implementation Decisions (locked)

### Operator rulings (2026-12-15)
- **D-01** Inlang plugins: option (b). Add `@inlang/plugin-message-format` and `@inlang/plugin-m-function-matcher` to `apps/frontend/package.json` `devDependencies` at versions the dependency-age gate admits, and point `modules` at their built entry (`dist/index.js`) in `node_modules`. First check that the inlang SDK resolves a local path in `compile()` and in the Vite plugin; only if it does not, fall back to (a), vendoring the two bundles under `apps/frontend/project.inlang/plugins/`, and record why. Done when a compile with the CDN unreachable produces the full catalogue, `yarn install` and `yarn dedupe --check` are clean, and `turboBuildInputsGate` passes.
  - **D-01a** (research finding, to be confirmed by the plan's first task) The SDK resolves a non-`http` `modules` entry against the **parent** of the `.inlang` directory (`absolutePathFromProject` takes `dirname(projectPath)`), the same base the `pathPattern` entries use, not against `project.inlang/` as the todo says. For `./project.inlang` that is `apps/frontend/`; for the generated `./.instance/project.inlang` it is `apps/frontend/.instance/`. So `instanceInlangProject` must rebase local `modules` entries exactly as it rebases `pathPattern` entries.
  - **D-01b** (footprint, recorded for the operator) The plugins' npm packages declare runtime dependencies that the SDK never loads (it reads `dist/index.js` as text and imports it as a `data:` URL; both bundles are self-contained). Installing them adds `@inlang/sdk` 4.3.x, `@lix-js/sdk` 0.20.1 and through it `binaryen` (about 96 MB unpacked) and `@bytecodealliance/jco-transpile`, plus `@babel/parser` and a `svelte ^5.57.2` range. The ruling's only fallback condition is the SDK refusing a local path, so the plan follows (b) and measures the footprint. If the operator, shown the footprint, rules (a) before plan 01 runs, the executor takes plan 01's written-out (a) branch instead and records the ruling.
  - **D-01c** (operator ruling, 2026-12-15, before plan 01 ran) **(a) Vendor the plugins.** Shown the footprint in D-01b, the operator ruled to copy the two built bundles into `apps/frontend/project.inlang/plugins/` (the exact files the CDN serves today, `@inlang/plugin-message-format` 4.6.4 and `@inlang/plugin-m-function-matcher` 2.4.6, byte-identical to the checkout's cached copies) and point `modules` at them, with each bundle's source URL, version and SHA-256 recorded beside it. No devDependency, no `resolutions` entry and no `yarn.lock` change. Plan 01 takes its (a) branch; D-13 does not apply.
- **D-02** `getLinkText`: drop `tldts`; the label is the registrable name by a heuristic: strip trailing dots and a leading `www.`; take the second-to-last label, or the third-to-last when the last two labels form a two-part suffix from a short in-code list (at least `co.uk`, `org.uk`, `ac.uk`, `com.au`, `co.jp`, `com.br`, `github.io`, `gitlab.io`, `netlify.app`, `vercel.app`, `pages.dev`). Keep `punycode` for Unicode IDN labels. `localhost`, an IP address and a bare suffix give `undefined`. `InfoAnswer` imports `getLinkText` statically, so a link list is in the SSR HTML. Remove `tldts` from `apps/frontend/package.json` if nothing else in the frontend uses it (its lock entry stays: `tough-cookie` depends on it). The test records that an unlisted multi-part suffix gives the wrong label (`example.gov.pl` gives `Gov`). Bundle sizes are checked against the figures in `254-08-SUMMARY.md`.
- **D-03** Demo election name: the default template's `name` and `short_name` are built from the year of `SEED_ELECTION_DATE`, so they cannot disagree with `election_date` again. A dev-seed unit case, red first.
- **D-04** Embedding spike: measure what the Voter App keeps inside a third-party iframe: `localStorage` (answers, selections), the Supabase auth cookies (SameSite, partitioning / CHIPS), and whether `frame-ancestors` plus an allowlist setting is enough. Write the findings and a recommendation (iframe vs script embed) into a spike note in this phase directory and into the todo. The todo stays pending with `needs_decision: yes`.
  - **D-05** Spike constraints: only Chromium is installed (`/opt/pw-browsers`); `playwright install` is never run. Chromium is measured with a cross-site iframe harness on local origins (for example `127.0.0.1`, `localhost` and `127.0.0.2` on different ports, which are three different sites). Firefox and Safari behaviour is recorded from their documented policies, each cited by URL and access date and marked **not measured**, and the note lists the measurements the operator would run on their own machine. Scratch harnesses live in `/tmp/claude-0/s/265529498115/scratchpad`, never in the repo; nothing is written under `apps/supabase/supabase/functions`. No product file changes.
  - **D-06** The spike decides nothing: the recommendation is advice for the operator's decision.

### Run rules (phase 254's D-15/D-16/D-16a, renumbered)
- **D-07** Plans run one at a time in the main checkout: one stack, one dev-server port, no worktrees. Every plan depends on the one before it.
- **D-08** Within plans, only targeted runs: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/256-NN-<project> --no-db-reset --no-watch --project <p>`, started with Bash `run_in_background` and a 7200000 ms timeout, after `openvaa-stack-up` if Docker is down. Each new or rewritten E2E test goes red first, then green; unit tests the same. After each run, `node tests/scripts/e2e-evidence.mjs <dir>`. A run counts only when `wrapper-exit` is 0, there is no `VOID-host-suspend.txt`, and unexpected, flaky, skipped and did-not-run are all 0. A void run is repeated under a new name and kept. Nothing is written under `apps/supabase/supabase/functions` while a run is going. The runs cover every project whose spec or fixture the plan changes and every project whose tests drive a route or helper the plan's served change serves; the wrapper keeps only its last `--project`, so it is one run per project, or one chain run (for example `perm-closed-project`, whose dependencies are all 139 projects) when the mapped set spans the chain, as 254-08 did.
- **D-09** Each plan records its per-project test-count deltas and title pins against `tests/e2e-runs/255-final` (1034 in 139 projects; per-project counts in its `summary.json` `byProject`, identities in its `results.json`) plus the deltas earlier 256 plans recorded: a run is compared with that running expectation, never with a fixed 1034. A plan whose change serves no route, helper, spec or fixture says so with the reason and makes no run.
- **D-10** The run check every E2E verify uses: the run directory exists; a directory holding `VOID-host-suspend.txt` is skipped and not counted; every counted directory has `wrapper-exit` 0 and a `summary.json` with `counts.failed`, `counts.flaky`, `counts.skipped` and `counts.didNotRun` all 0; and at least one counted directory exists. Written as a shell loop in each verify, so no verify passes on an empty glob.
- **D-11** The phase's last plan makes one full run (no `--project`) named `256-final` and judges it against `255-final` with the summed deltas; a void run is repeated as `256-final-2`, a red one is diagnosed and fixed, never retried into green.

### Coordination
- **D-12** Each plan measures its files' overlap with `origin/feat/voter-production-readiness` (v2.20), `origin/feat/admin-content-editing` (v2.21) and `origin/feat/multi-tenant-foundations` with `git diff --name-only origin/akita-ship-wip...origin/<branch>` (after `git fetch` of the four refs) and writes a `## Restack note` in its SUMMARY: the shared files, the exact lines this plan added or removed in them, and what a restack must redo (for example re-run `yarn install` and `yarn dedupe --check`, or re-apply a hunk). Research measured the starting overlap (RESEARCH § 6).
- **D-13** Dependencies obey `.yarnrc.yml` `npmMinimalAgeGate: 7d` (yarn enforces it at resolution). Each package-manager install is preceded by RESEARCH's Package Legitimacy Audit. A new descriptor that would add a second lock resolution of a package the app already resolves (for example `svelte`) must not bump the app's own resolution; it is pinned back with a parent-scoped `resolutions` entry in the root `package.json`, recorded with the reason.
- **D-14** No migration.

### Records and commits
- **D-15** Todo closure: each plan appends `## Resolution (phase 256, <date>)` to its todo in `.planning/todos/pending/` (plan, commits, red-then-green or measurement). The spike appends `## Spike findings (phase 256, <date>)` to `2026-11-28-voter-app-embeddable.md`, which stays pending with `needs_decision: yes`. The last plan moves the three resolved todos to `.planning/todos/completed/` with `resolves_phase: 256` after its full run is green, and writes the ledger.
- **D-16** Commits: one per logical change, each ending with the two attribution trailers exactly as the orchestrator's brief gives them (`Co-Authored-By:` and `Claude-Session:`). No model names in files. CLAUDE.md § Comment Hygiene applies to every comment added or changed under `apps/`, `packages/`, `tests/` and `infra/`. Each plan ends with `git push origin feat/test-speed-and-debt`, never forced.
- **D-17** After `256-final` is green, the operator's standing authorisation (255 CONTEXT D-21/D-33) applies: `git fetch origin akita-ship-wip`, `git merge-base --is-ancestor origin/akita-ship-wip HEAD`, then `git push origin HEAD:akita-ship-wip`, never forced; if the ancestry check fails, nothing is pushed and the divergence is recorded in STATE.md for the operator.

### Claude's Discretion
- Plan order: inlang (01), `getLinkText` (02), demo name (03), spike (04), close (05). 01 and 02 both change `apps/frontend/package.json` and `yarn.lock`, so they are sequential in any case; the spike runs last before the close so that its dev server and seed data do not overlap a plan's targeted runs.
- Plugin versions: exact pins (no caret), the newest each the age gate admits on the day. The CDN serves `@inlang/plugin-message-format` 4.6.4 and `@inlang/plugin-m-function-matcher` 2.4.6 today (their `dist/index.js` is byte-identical to the checkout's `project.inlang/cache/plugins/` entries); both were published 2026-12-08 at about 22:35-22:37 UTC, so the gate admits them from 2026-12-15 about 22:37 UTC, and the previous versions (4.6.3, 2.4.5, 2026-12-03) before that.
- A guard test, `apps/frontend/scripts/i18n/inlangModules.test.ts`: every `modules` entry of `project.inlang/settings.json` is local, resolves (against the project's parent) to an existing file inside a package the frontend declares in `devDependencies`, at the version it declares.
- `getLinkText` stays in `linkText.ts` (not folded back into `links.ts`), so `checkUrl`'s many importers do not pull `punycode`; only `InfoAnswer` and its route closures do.
- The SSR proof of a link list is a unit case that renders `InfoAnswer` through `svelte/server` `render` in a node-environment test file, since no seeded E2E dataset holds a `linkList` answer.
- Spike harness: an HTTPS terminating proxy with a self-signed certificate for `127.0.0.1`, `localhost` and `127.0.0.2` in front of the dev server (if plain-http loopback origins cannot store `Secure` cookies at top level, which a first-party control checks), test endpoints that set cookies with the app's own attributes and their `SameSite=None; Secure` and `Partitioned` variants, and header injection (`Content-Security-Policy: frame-ancestors …`) for the allowlist check. The spike note is `256-SPIKE-EMBEDDING.md`.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/test-speed-debt/ROADMAP.md` § Phase 256 (SC-1..SC-6)
- `.planning/workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/256-RESEARCH.md`
- `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-CONTEXT.md` (the run rules this phase follows)
- `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-05-SUMMARY.md` (the offline reproduction recipe, the guard, § Option recorded)
- `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-06-SUMMARY.md` (`SEED_ELECTION_DATE`)
- `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-08-SUMMARY.md` (the `tldts` change, § Bundle, § Files shared with other branches)
- `.planning/milestones/v2.22.1-phases/254-milestone-code-debt/254-13-PLAN.md` (the gates, full-run and ledger shape)
- `.planning/milestones/v2.22.1-phases/255-planning-reference-sweep/255-CONTEXT.md` D-21, D-33 (the akita fast-forward)
- CLAUDE.md § E2E Hard Rule, § Comment Hygiene; `.agents/code-review-checklist.md`
</canonical_refs>

<deferred>
## Deferred Ideas (not in this phase)

- Building any embedding support (a `frame-ancestors` setting, `kit.embedded`, auto-height, a publishers' guide page, an iframe E2E): after the operator decides on the spike's recommendation.
- Measuring Firefox and Safari: on the operator's machine, from the spike note's list.
- Bumping the frontend's own `svelte` to satisfy a plugin's declared range.
- The other pending todos: the voter-journey reload operator questions, D1/D2, the enforcing planning-reference check after the restacks.
</deferred>
