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
