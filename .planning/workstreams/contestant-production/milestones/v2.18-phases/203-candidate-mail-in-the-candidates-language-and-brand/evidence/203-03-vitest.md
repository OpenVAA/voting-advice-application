# 203-03 unit evidence

Worktree `/home/user/vaa-wt/p203`, branch `gsd/v2.18-phase-203-exec`. No database command.

## Task 1: branded, overridable templates

Derivation check before changing the E2E constants: `grep -rn "translationOverrides\|dynamic.appName" packages/dev-seed/src/templates tests/tests/data tests/tests/setup` printed nothing, so the base dataset sets no app-name override and the constants use the catalogue names.

### RED

2026-12-01 ~20:45 UTC, `cd apps/supabase && yarn vitest run supabase/functions/account-access/mailTemplates.test.ts`, the rewritten test file against the unchanged module: `Tests  125 failed | 129 passed (254)`. Failing cases, grouped (`<l>` = each of the seven locales):

```
7 the default app names > equal in <l> the name the catalogue gives dynamic.appName in dynamic.json
7 × 3 <mail> in <l>, with no settings > starts its subject with the app name of its locale
7 × 3 <mail> in <l>, with no settings > holds no markup character in its sentences
7 × 3 <mail> in <l>, with no settings > has five parts, none of them blank
7 the address-confirmation mail in every locale > says in <l>, in the sign-in mail's own words, that the link works once and only the newest one works
7 the address-confirmation mail in every locale > differs in <l> from the sign-in and the recovery mail in every part but that sentence
5 the default subjects > are as shipped (0..4)
the overrides > an app-name override in sv names the sv mails and leaves the fi mails as shipped
the overrides > a sentence override is inserted as text in the text part and escaped in the html part, with the app name
the overrides > a subject override replaces the subject, with the app name
the overrides > the app name is escaped in the html part
the overrides > a sentence holding a link marker is inert text, and the link stays once per part in its own paragraph
the overrides > an override in fi only leaves the en mail as shipped
the overrides > ignores {a subject override with a newline | … with a carriage return | … over 200 characters | an app name with a newline | … with a carriage return | … over 100 characters | another sentence over 1000 characters | an empty sentence} for the shipped text
the overrides > keeps a subject override of exactly 200 characters and an app name of exactly 100 after trimming
resolveMailLocale > returns the default for <input> with no fallback, and the fallback when it is in the set (13 inputs)
parseMailSettings > … (every case: the function did not exist)
```

### GREEN

- Same command after the module change: `Tests  254 passed (254)`.
- `yarn vitest run supabase/functions/account-access/`: `Tests  837 passed (837)` (the subject comparisons of `linkIssue.test.ts` and `addressConfirmation.test.ts` now read the rendered subject, since the records hold `{appName}: …`).
- `yarn test:unit:tests` (the `tests/` unit files, incl. `invitationConstants.test.ts`): `Test Files  22 passed (22)`, `Tests  495 passed (495)`.
- `git grep "for the voting advice application\|Kirjautumislinkki vaalikoneeseen" -- . ':!.planning'` lists only a dated staging log line in `infra/envs/staging/aws/README.md` (a record of a past mail, left as written).

## Task 2: the settings read in both mail paths

### RED

2026-12-01 ~20:55 UTC, `cd apps/supabase && yarn vitest run supabase/functions/account-access/`, with `mailSettings` added to both deps fakes, the new cases written and the order assertions given the settings step after the sign-up check (link issue) and after the caller checks (address confirmation), against the unchanged modules: `Tests  53 failed | 797 passed (850)`. The new cases among them:

- `linkIssue.test.ts > the project's mail settings >` are read once, for the request's project, after the sign-up check and before the confirm page is asked about; name the sign-in mail / the recovery mail with the project's app name in the request's locale (a); give the project's default locale to a request with no locale, for the confirm page and the mail (b); that cannot be read leave the mail as shipped and write one fixed log line (c); that cannot be read, with a logger that throws, still send the mail (c2)
- `addressConfirmation.test.ts > confirmAddress: the project's mail settings >` are read once … before the slot; name the mail with the project's app name (a); give the project's default locale to a request with no locale (b); that cannot be read leave the mail as shipped and write one fixed log line (c)
- the 41 order cases of both files whose step lists now hold `mailSettings` (d)

Guards that passed before the change by design: "are not read for a request the sign-up check refuses" / "for a caller who may not ask", and the address-confirmation (c2) case.

### GREEN

- Same command after the change: `Tests  850 passed (850)` (two address-confirmation cases that read the slot call by position, `recorded.calls[1]`, now read `recorded.calls[2]`).
- `yarn workspace @openvaa/supabase test:unit`: `Test Files  36 passed (36)`, `Tests  1353 passed (1353)`.
- `TURBO_ENV_MODE=loose yarn workspace @openvaa/supabase typecheck` (deno check): exit 0.
- `grep -c "resolveMailLocale(request.locale, settings.defaultLocale)"`: 1 in `linkIssue.ts`, 1 in `addressConfirmation.ts`; `index.ts` calls `rpc('account_access_mail_settings', { p_project_id` in both deps builders and parses with `parseMailSettings`.

## LINT

- After the docs and the instance note: `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (docs and frontend svelte-check 0 errors; the printed lint warnings are in files this plan does not touch). `yarn format:check` reports only the untouched docs quick-start page.
