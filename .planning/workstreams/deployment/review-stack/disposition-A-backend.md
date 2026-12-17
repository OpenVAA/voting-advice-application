# Review-stack sweep disposition: group A-backend

Source branch `gsd/from-deployment-terraform-supabase`, diff `origin/akita-ship-wip...HEAD`, swept at `515aaba92`. Applied: the general list of `.agents/code-review-checklist.md`, its § Supabase Backend and § Edge Functions (slice 03), the `database` skill, CLAUDE.md § Comment Hygiene and the `PUBLIC_PROJECT_ID` no-fallback rule. The Context Destructuring and Results Navigation invariants have no surface in these three slices (no Svelte, no route).

## Slice 02: `packages` excluding `packages/dev-seed`

17 changed files: 16 reviewed, 1 skipped as import-only (`packages/shared-config/eslint.config.mjs`).

| File : anchor | Item / rule | Disposition |
| --- | --- | --- |
| `packages/app-shared/src/settings/staticSettings.schema.ts` : `StaticSettingsSchemaParity` | no repeated code (the schema restates `StaticSettings`) | not-a-finding: the restatement is held equal to the type at compile time, optional members included, so it cannot drift silently |
| `packages/app-shared/src/settings/staticSettings.schema.ts` : `isSafeAssetUrl` | OWASP (injection into CSS / HTML) | not-a-finding: hex-only colours, a closed font-name class and an asset-URL rule (single leading `/`, no `..`, `https:` only, no quote, bracket, paren, backslash or whitespace) close the escape; each rejected shape is a test case |
| `packages/app-shared/src/settings/resolveStaticSettings.ts` : `resolveStaticSettings` | OWASP (prototype pollution) | not-a-finding: `mergeSettings` never merges `__proto__`, `constructor` or `prototype`, and the test parses a real `__proto__` key |
| `packages/app-shared/tsup.config.ts` : `instanceStaticSettings` | errors handled and logged | not-a-finding: invalid JSON and a schema failure both fail the build naming the file; the label is the fixed `instance/staticSettings.json` whatever `overlayPath` is, which is cosmetic in the tests' throwaway directories only |
| `packages/app-shared/src/settings/staticSettings.type.ts` : `logo`, `*-content` | docs for new settings | not-a-finding: documented in `developers-guide/configuration/static-settings` (`colors`, `logo`, the instance overlay) and the publishers' look-and-feel page |
| `packages/supabase-types/package.json` : `generate` | build correctness (`--local` dropped) | not-a-finding: CLI 3.3.0 `gen types --help` reads "Local by default. Pass --remote for the linked project" |
| `packages/supabase-types/src/database.ts` : `ComputedFields: never` | generated file | not-a-finding: the CLI 3 generator's output, no hand edit |
| `packages/{llm,dev-tools,argument-condensation}/package.json` | dependencies | not-a-finding: patch/minor bumps within the same majors |

## Slice 03: `apps/supabase`

39 changed files: 39 reviewed, 0 skipped. Migrations 00006–00008 were read and not edited.

| File : anchor | Item / rule | Disposition |
| --- | --- | --- |
| `tests/database/31-storage-cleanup.test.sql` : "Without a `secret_key` row" | Comment Hygiene (historical narrative: "a row under the former key") | fixed `553d62d19` |
| `functions/_shared/apiKeys.ts` : `secretKey`, `publishableKey` | § Edge Functions: `createClient()` with the service role; no defaulted env | not-a-finding: the admin clients take the secret key (acts as `service_role`) through one reader; the two name variables go through `requireEnv`, a missing key throws naming the variables and no value |
| `functions/account-access/contract.ts` : `admitWitness` | OWASP (credential comparison) | not-a-finding: every comparison is constant-time and whole-value, an empty key admits nothing, and `privilegedKeyList` drops the legacy service-role key once the secret dictionary gives one |
| `functions/send-email/index.ts` : `callerMayOnProject(callerClient` | § Edge Functions: refuse before any service-role client exists | not-a-finding: `secretKey()` is read only after the gate, pinned by `flowConformance.test.ts` |
| `functions/_shared/apiKeyReadSites.test.ts` | tests assert behaviour, not incidentals | not-a-finding: a source-level read-site guard of the same kind as `identity-callback/envReadSites.test.ts`; its counts are derived from the source, not fixed numbers |
| `schema/400-storage.sql` : `delete_storage_object` headers `CASE` | OWASP (key sent to the right place) | not-a-finding: a value beginning `sb_` goes in `apikey` alone, any other as a Bearer; the path whitelist runs before the key is read; a publishable key pasted by mistake would only make the delete fail (bootstrap refuses it, per the operations guide) |
| `schema/*.sql` : `SET search_path = ''` on 27 functions, `REVOKE EXECUTE` on 7 definer trigger functions | § Supabase Backend: definer functions pin `search_path`, schema-qualified calls | not-a-finding: the two SQL-language functions given a `SET` clause (`get_nominations`, `get_questions`) are RPCs no policy calls, so losing inlining costs nothing; `60-function-hardening.test.sql` holds both properties over the whole of `public` |
| `schema/107-feedback.sql` : `check_feedback_rate_limit` `DELETE ... FOR UPDATE SKIP LOCKED` | errors / concurrency | not-a-finding: mirrors `access_caller_take`; deletes only other addresses' ended windows; `61-feedback-rate-limit-retention.test.sql` pins it |
| `tests/database/60-*.test.sql`, `61-*.test.sql` | § Supabase Backend: BEGIN/ROLLBACK, `create_test_data()`, assertion patterns | not-a-finding: both follow the transaction boundary pattern and use `is()`/`ok()`/`throws_ok()` |
| `migrations.manifest.json` + migrations 00006–00008 | three-part schema change; frozen migrations | not-a-finding: each has its manifest line and a WHAT IT CHANGES / WHAT IT LEAVES header; nothing edited |
| `config.toml` : `[local_smtp]`, `[auth.email] enabled`, `otp_length = 10` | docs | not-a-finding: `apps/supabase/README.md` states the eight guarded auth keys and `scripts/assert-auth-signup-closed.mjs` checks `otp_length` |
| `functions/.env.example` : `FUNCTIONS_*_KEY_NAME` | docs for new behaviour | not-a-finding: documented in the edge-functions, environmental-variables, authentication, hosted-settings and operations pages |
| Cross-slice (slice 12): `.claude/skills/database/SKILL.md` Service Patterns § 1 / § 7, `.agents/code-review-checklist.md` § Edge Functions | docs drift | not-a-finding for slice 03; for the slice-12 owner: § 7's required-variable lists name neither `FUNCTIONS_SECRET_KEY_NAME` nor `FUNCTIONS_PUBLISHABLE_KEY_NAME` (every function now requires them through `apiKeys.ts`), § 7's `_shared/` module list omits `apiKeys.ts` and `apiKeyResolution.ts`, and the checklist item "createClient() with service_role key" predates the secret key that now acts as that role |

## Slice 04: `packages/dev-seed`

18 changed files: 18 reviewed, 0 skipped.

| File : anchor | Item / rule | Disposition |
| --- | --- | --- |
| `tests/integration/default-template.integration.test.ts` : "WHERE THIS RUNS IN CI" | Comment Hygiene (historical narrative: "and always has. While that was the ONLY job ... never executed in CI at all") | fixed `c4a3b95f2` |
| `tests/integration/default-template.integration.test.ts` : `makeAnonClient` doc | comment accuracy (named the service-role key where the module now reads `SUPABASE_SECRET_KEY`) | fixed `c4a3b95f2` |
| `src/writer.ts` : constructor `@throws` | documentation (the sentence "The secret key's also names ..." did not parse) | fixed `c4a3b95f2` |
| `src/supabaseAdminClient.ts` : `SUPABASE_SECRET_KEY` fallback literal | OWASP (embedded credential) | not-a-finding: the published local demo JWT, as the comment states; it authenticates against no hosted project, and the client refuses a non-local URL unless opted out |
| `src/supabaseAdminClient.ts`, `tests/{ensureProject,projectScopedContaminationIsolation,integration/default-template.integration}.test.ts` : the demo JWT literal | no repeated code | not-a-finding for this PR: the four copies predate the branch; the diff only renames the variable each reads |
| `src/cli/help.ts`, `src/cli/teardown-help.ts`, `README.md` | docs for the renamed variable | not-a-finding: `SUPABASE_SECRET_KEY` documented in the CLI help, the README, the quick start and the development-environment page |
| `tests/integration/default-template.integration.test.ts` : the `type` specifiers in the two top imports | lint | not-a-finding: pre-existing and outside the package's lint scope (`eslint src/`); not touched |
| `tests/ciDockerImageBuildGate.test.ts`, `tests/turboBuildInputsGate.test.ts` : instance overlay | tests assert behaviour | not-a-finding: both read the resolved Dockerfile order and turbo task graph, not config text counts |

No decision-needed findings.

Fast checks on the touched files: prettier clean; `yarn assert:comment-hygiene` 0 violations; `packages/dev-seed` `writer.test.ts` 33/33; `@openvaa/supabase` unit 1328/1328; app-shared `src/settings` 100/100.

Blind spots: the pgTAP suite and `yarn check:schema-equivalence` were not run (both need a reset local database or Docker, and the sweep forbids stack resets), so the claims that every name in the 27 re-pathed function bodies is qualified and that `schema/` equals the eight migrations rest on `60-function-hardening.test.sql` and the CI `sql-lint` job, not on a run here; `yarn db:lint:sql` was not run for the same reason; the Edge Functions were not run against a live edge runtime (no E2E per the brief), so the key resolution is proven by its unit tests and the read-site guards only; `yarn typecheck` (the Deno check of the functions) was not run because no type changed.
