---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 05
subsystem: supabase edge functions, e2e, infra, docs
tags: [branding, mail, account-access, edge-function, deno, env, terraform, e2e]
status: complete
requires:
  - 220-02 (account_access_mail_settings answers `branding: { theme, logo }`)
  - 220-03, 220-04 (the closure this run takes over)
provides:
  - "`_shared/mailBranding.ts`: `parseMailBranding`, `parseAssetsOrigin`, `mailContentColor`, `renderBrandedHtml`, `MailBranding`"
  - "`_shared/escapeHtml.ts`: the one `escapeHtml`, re-exported by `mailTemplates.ts`"
  - "`MailSettings.branding` and the `render()` hook: branded html for the sign-in and recovery mails only"
  - "`PUBLIC_ASSETS_URL`: required by `account-access` link issues, declared in both env templates, written by the E2E wrapper, sent by Terraform"
  - "candidate-mail asserts the unbranded mails' plain html"
affects: [220-11, 220-12]
tech-stack:
  added: []
  patterns:
    - "An Edge module restates an app-shared rule and a vitest parity test pins it to the app-shared source (here `evaluateTheme`/`deriveTheme`)"
key-files:
  created:
    - apps/supabase/supabase/functions/_shared/mailBranding.ts
    - apps/supabase/supabase/functions/_shared/mailBranding.test.ts
    - apps/supabase/supabase/functions/_shared/escapeHtml.ts
  modified:
    - apps/supabase/supabase/functions/_shared/mailTemplates.ts
    - apps/supabase/supabase/functions/_shared/mailTemplates.test.ts
    - apps/supabase/supabase/functions/account-access/index.ts
    - apps/supabase/supabase/functions/account-access/linkIssue.test.ts
    - apps/supabase/supabase/functions/account-access/flowConformance.test.ts
    - apps/supabase/supabase/functions/.env.example
    - .env.example
    - apps/frontend/tsconfig.json
    - tests/scripts/e2e-run.sh
    - tests/tests/specs/contestant/candidate-mail.spec.ts
    - infra/modules/supabase/function-secrets.tf
    - infra/modules/supabase/tests/settings.tftest.hcl
    - infra/envs/staging/supabase/README.md
    - apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
decisions:
  - "220-05: the parity test compares with `evaluateTheme(input).theme.light['primary-content']` for every corpus input (a very light primary on a white base fails another pair, so `deriveTheme` throws there) and with `deriveTheme` itself for each input it accepts; no input is skipped"
  - "220-05: the E2E wrapper's edge env takes `PUBLIC_ASSETS_URL` from the root `.env`'s `PUBLIC_SUPABASE_URL` (through `read_env_var`), the value the dev server reads; the wrapper does not hand the dev server that value itself"
  - "220-05: the Terraform value is `https://${supabase_project.this.id}.supabase.co` (no module input carries the API URL); settings.tftest.hcl overrides the mocked project's id at plan time so the value assertions stay known"
  - "220-05: `account-access` requires `PUBLIC_ASSETS_URL` only when building link-issue deps; the address-confirmation deps do not read it, pinned by flowConformance"
metrics:
  duration: about 30 min of execution plus 60 min of E2E runs (59-min whole-closure run)
  completed: 2026-12-15
  tasks: 3 of 3
  files: 23
---

# Phase 220 Plan 05: Branded sign-in and recovery mails in account-access Summary

`account-access` now brands the html part of its sign-in and recovery mails from the `branding` member that `account_access_mail_settings` gained in plan 02. A raster light logo (png, jpg, jpeg or webp, stored at `<projectId>/project/branding/<lowercase uuid>.<ext>`) heads the mail by its public URL, `<PUBLIC_ASSETS_URL>/storage/v1/object/public/public-assets/<path>`, with the app name in the mail's locale as `alt`. An SVG logo, a missing one or a path of any other shape gives a 20px bold app-name line instead. A valid light `primary` turns the link into a `role="presentation"` table button whose text colour is `primary-content`: the override when it is a six-digit hex, else black or white by the `deriveTheme` rule. The button is dropped below 4.5:1. All of this lives in the new `_shared/mailBranding.ts`. `mailTemplates.ts` changes by 14 lines of code (an optional `branding` on `MailSettings`, a trailing parameter on `render()`, a ternary on its html, and the import and re-export of `escapeHtml`, which now lives in `_shared/escapeHtml.ts`). A project with no valid branding gets byte-identical html, and the text part is unchanged in every case. The address-confirmation mail and the notices stay plain. `PUBLIC_ASSETS_URL` is read through `requireEnv` with no fallback and checked by `parseAssetsOrigin`, which accepts only a bare http(s) origin. It is declared in both env templates, written by the E2E wrapper and sent by Terraform.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | 413c6550a | test(220-05): add failing tests for the branded account mail |
| 1 GREEN | 786ef8362 | feat(220-05): derive the account mail's logo and button from the stored branding |
| 2 RED | 05ef62b9c | test(220-05): add failing tests for branded sign-in and recovery mails |
| 2 GREEN | d4df76fc5 | feat(220-05): brand the sign-in and recovery mails of account-access |
| 2 env | a227781e7 | chore(220-05): send PUBLIC_ASSETS_URL to the Edge Functions everywhere they run |
| 2 docs | 85ce4fac1 | docs(220-05): branded account mail and PUBLIC_ASSETS_URL |
| 3 | 5c2d7d05e | test(220-05): candidate-mail asserts the unbranded account mail's plain html |
| fix | dbb0f7a02 | fix(220-05): the frontend type check lists the mail module's new imports |

## What was built

- **Task 1.** RED: the test file failed to import the missing module. GREEN: 60/60 tests in `mailBranding.test.ts`. The parity corpus has 8 inputs: the static theme, `PERM_BRANDING_THEME` (imported from the dev-seed source without trouble), `#f5f5f5`, `#111111`, `#767676` and `#757575`, which sit either side of the black/white crossover and resolve to black and to white, an uppercase primary, and a `primary-content: '#FFFFFF'` override. The suite covers the hostile logo paths (another project, `..`, an encoded traversal, an uppercase uuid, svg, gif, an uppercase extension, a quote, a trailing newline, outside the branding folder, a number, null), a project id that is matched as a literal and not as a regex, and the hostile primaries (`#fff`, `red`, `#123456;x`, `#123456"`, `javascript:`, a number). It also covers the invalid and valid overrides, the drop below 4.5:1, the null answers, and `parseAssetsOrigin` both accepting and refusing (the refusal message names the variable and never the value). For the html it checks the exact UI-SPEC structure, the text fallback, the plain link paragraph, and the escaping of the href, alt, label and sentences. `escapeHtml` was moved unchanged.
- **Task 2.** RED: 30 failures (28 cases in `mailTemplates.test.ts`, covering the 2 mails × 2 brandings × 7 locales, plus 2 in `linkIssue.test.ts`). GREEN: supabase 42 files, 1718 tests. Every pre-existing `mailTemplates.test.ts` expectation is unchanged (`git diff -U0 | grep -c '^-[^-]'` = 0). `account-access/index.ts` adds `configuredAssetsOrigin()`, which `linkIssueDeps()` calls once when it is built. `mailSettings` returns `{ ...parseMailSettings(data), branding: parseMailBranding(...) }`. `addressConfirmationDeps` does not read the variable, which `flowConformance.test.ts` pins. `linkIssue.ts` needed no change, because the settings already flow into `renderSignInMail`/`renderRecoveryMail`.
- **Task 3.** `expectPlainHtml(mail, locale)` in candidate-mail checks both recovery mails (sv with overrides, fi shipped): no `<img`, `<table` or `bgcolor`; the html starts with `<div lang="<locale>"><p>`; cheerio finds exactly one root element with that `lang` and four `<p>` elements; the second `<p>` holds exactly one `a[href]`, whose href equals the link line of the text part. The title is unchanged.

## E2E

Every run used `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir … --no-db-reset --no-watch --project <p>'`.

- **Red, `tests/e2e-runs/220-05-candidate-mail-red`** (`--project candidate-mail`, head 5c2d7d05e). For this run `parseMailBranding` was temporarily changed, uncommitted, to answer `{ logo: null, button: { background: '#000000', color: '#ffffff' } }`; the change was reverted with `git checkout -- apps/supabase/.../mailBranding.ts`. Result: `wrapper-exit` 1, not void. 4 expected and 1 unexpected, 0 flaky, 0 did not run. The one failure is candidate-mail "account-access mails carry the project’s name and overrides", at `expect(mail.html).not.toContain('<table')`. That the mail was issued at all also shows that the wrapper's edge env carries `PUBLIC_ASSETS_URL`.
- **Green, `tests/e2e-runs/220-05-candidate-mail`** (head 5c2d7d05e, clean tree): `wrapper-exit` 0, not void. 5/5 expected across `data-setup-base` 1, `candidate-mail` 3 and `data-teardown-base` 1.
- **Final targeted run, `tests/e2e-runs/220-05-perm-closed-project`** (`--project perm-closed-project`, the whole closure), at head `dbb0f7a02`, the last code commit, on a clean tree. It ran 10:47:33Z–11:46:00Z. `wrapper-exit` 0, not void, restore ok. Result: 1059 expected, 0 unexpected, 0 flaky, 0 skipped, 0 did not run, across 141 projects. It covers every project that drives `account-access` (`candidate-mail`, `invitation-contract`, `invitation-landing`, `contestant-identity-provider`, `perm-localisation-positive`, `perm-closed-project`, …) with the new edge env and plan 02's widened `account_access_mail_settings` answer, so it also takes over plan 02's whole-suite coverage.

Deltas: against `tests/e2e-runs/219-full-2/results.json` (1059 tests, 141 projects), the per-project test count changes by 0 in every project, no project is added or removed, and the (file, title) set per project is identical. Against `tests/e2e-runs/220-04-perm-closed-project` the result is the same: 0 differences. The candidate-mail runs' three projects also show 0 delta against 219-full-2. No test was added or renamed; the new assertions sit inside an existing test.

After the restore, `imgproxy is running`.

## Gates

- `yarn build`: 14/14
- `yarn lint:check`: exit 0. This includes `typecheck`, `typecheck:tests`, `assert:comment-hygiene` (0 violations), `assert:edge-env-defaults` (0 violations), `assert:env-pair-registry` (0), `assert:edge-function-env` (13 required names, now including `PUBLIC_ASSETS_URL`, 0 violations), `assert:env-names-current` and the other asserts. Run twice, the second time after the last code commit.
- `yarn format:check`: clean
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (3938 files) after dbb0f7a02; before it, 3 errors (see deviation 1)
- `yarn test:unit` (whole repo): 27/27 tasks
- Deno typecheck (`yarn workspace @openvaa/supabase typecheck`, `deno check .`): exit 0. A planted `const planted: number = 'x'` in `mailBranding.ts` failed the check, so it does bite; the plant was reverted.
- supabase vitest: 42 files, 1718 tests
- `yarn assert:edge-function-env apps/supabase/supabase/functions/.env` and `yarn check:env-local`: **cannot run here**, because this host has no `apps/supabase/supabase/functions/.env` (ENOENT; both fail closed). The same template-derived check passes against a scratch copy of the new `.env.example`.
- **Terraform:** `terraform` and `tofu` are not installed on this host, so `fmt`, `validate` and `test` were not run. The edits were checked at grep level: the name appears in `function_secret_names` and in the secrets list, all three name sets in `settings.tftest.hcl` include it, both value maps include `PUBLIC_ASSETS_URL = "https://exampleref.supabase.co"`, and the `=` alignment matches the longest key. CI runs them in job `infra-validate` (`.github/workflows/main.yaml`, `infra/scripts/terraform-checks.sh`, Terraform 1.17.2). The test file now has a file-level `override_resource { target = supabase_project.this, override_during = plan, values = { id = "exampleref" } }`, which needs Terraform ≥ 1.9. That holds on CI, but it is unverified here and should be watched on the first CI run.

## Deviations from Plan

1. **[Rule 3 - Blocking] The frontend type check lists the new modules** (dbb0f7a02). `apps/frontend/tsconfig.json` names `_shared/mailTemplates.ts` in `files`, because the translation-review scripts import it. Its new imports (`mailBranding.ts`, `escapeHtml.ts`, `guards.ts`) then failed `svelte-check` with "not listed within the file list". The three files were added; the translation-review tests pass 36/36. Found by the frontend check gate before the final run, and committed before it.
2. **[Rule 2] Parity comparison through `evaluateTheme`.** The plan said to skip inputs `deriveTheme` refuses. Instead every corpus input is compared with `evaluateTheme(input).theme.light['primary-content']`, the same derivation without the throw, and every accepted input is compared with `deriveTheme` itself as well, so no input is skipped.
3. **`isPlainObject` reused from `_shared/guards.ts`** in `mailBranding.ts` (and in `account-access/index.ts`) rather than redefined.
4. **More env plumbing than the plan listed.** The root `.env.example` gained `PUBLIC_ASSETS_URL` beside `SITE_URL`, for serving the functions against the root env (the template's Option A). The frontend does not declare the variable, so the app never sees it. The docs pages `edge-functions`, `deployment/operations` and `deployment/hosted-settings`, and the staging Supabase runbook (`infra/envs/staging/supabase/README.md`, including "apply it before deploying an account-access that reads it"), now list the new secret. `flowConformance.test.ts` adds `PUBLIC_ASSETS_URL` to its environment-read set and title, plus one case pinning that only the link-issue deps read it.
5. **Wrapper value source.** The wrapper does not give the dev server `PUBLIC_SUPABASE_URL`; the dev server reads it from the root `.env`. `edge.env` therefore takes `read_env_var PUBLIC_SUPABASE_URL`, and the generator throws when that is empty, which ends the run with status 9.
6. **No local functions `.env` and no stack restart.** This host has no `apps/supabase/supabase/functions/.env`. The default stack's edge runtime gets only `PUBLIC_PROJECT_ID` from `config.toml` (`[edge_runtime.secrets]`), so it has no `SITE_URL` either, and the E2E wrapper serves the functions with its own `edge.env`. Creating the file from the template would have loaded placeholder identity-provider values into the shared stack, so it was not created, and the plan's `db:stop`/`db:start` restart step had nothing to apply. The wrapper restarted the stack at the end of each run (restore ok).
7. **Pre-existing, out of scope:** `account-access/index.ts` and `mailTemplates.ts` carry ESLint `simple-import-sort` and `func-style` errors that HEAD already had. `apps/supabase` is not part of `turbo run lint`, and `send-email/templateVars.ts` keeps its own `escapeHtml`. None of these was changed.

## Restack note

220-RESEARCH Open Question 5 was resolved as deferred. The admin variants of the sign-in and recovery mails exist only on `origin/akita-ship-wip`. When this branch is restacked onto it, the admin sign-in and recovery render functions there need the same branding hook, passing `settings.branding` into `render()`, and their tests need the branded and unbranded cases this plan adds for the contestant variants (in `mailTemplates.test.ts`: the branded html in every locale with the subject and text unchanged, a null branding equal to the plain mail; and a `linkIssue` case). `escapeHtml` is re-exported from `mailTemplates.ts`, so `akita-ship-wip`'s export of it from that module converges on the one implementation in `_shared/escapeHtml.ts`. If the restack adds more modules to that import graph, `apps/frontend/tsconfig.json` `files` must list them too.

## Known Stubs

None.

## Threat Flags

None beyond the register. T-220-05: the hex and path patterns are applied before any value reaches `style`, `bgcolor` or `src`, everything passes through the one `escapeHtml`, and the unit tests feed `;`, quotes, `<`, `javascript:` and traversal. T-220-09: `requireEnv` with no fallback (`assert:edge-env-defaults` 0) and `parseAssetsOrigin` refuses any path, query, fragment or credentials. T-220-19: byte identity is pinned by the unchanged `mailTemplates.test.ts` and by the candidate-mail shape assertions, which went red under the planted branding.

## Self-Check: PASSED

- FOUND: mailBranding.ts, mailBranding.test.ts, escapeHtml.ts
- FOUND commits: 413c6550a, 786ef8362, 05ef62b9c, d4df76fc5, a227781e7, 85ce4fac1, 5c2d7d05e, dbb0f7a02
- FOUND: wrapper-exit 0 and no VOID marker in 220-05-candidate-mail and 220-05-perm-closed-project; wrapper-exit 1 in 220-05-candidate-mail-red
