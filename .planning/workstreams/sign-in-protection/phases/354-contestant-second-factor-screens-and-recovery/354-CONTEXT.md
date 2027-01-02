# Phase 354: Contestants' Second Factor, Screens and Recovery — Context

## What the other threads provide

- `claude/project-thread-iiou70`: `SecondFactorGate` in `#lib/dynamic-components/gates`, `ContestantSecondFactorGate` (verify-only today, `mode="setUp"` exists), `CONTESTANT_GATES` in `#lib/auth/gates`, and `passwordNeedsSecondFactor`.
- `admin-components` step 6: one "Your settings" component for both apps, with the two-step sign-in section. Step 3: the candidate page with `AdminPage` `tools`.

## Shape

1. One more entry in `CONTESTANT_GATES`, id `secondFactor`, on the fact the Contestant App's protected layout reads from `get_caller_second_factor(project)`; set-up mode when the project requires a factor and the account has none.
2. The settings component shows the two-step section in the Contestant App when the project's effective value is not `off`, and hides "turn off" under `required`.
3. Command `removeContestantSecondFactor` (payload: entity type and id, or the user id of a grant on it): a definer function that checks `user_can` for the project, deletes the account's rows of `auth.mfa_factors`, writes the audit line. It refuses an account that also holds an administrative grant: an administrator's factor is not a project administrator's to remove. The button goes in the candidate page's tools after step 3 has landed.
4. The removal triggers Phase 350's "factor removed" mail by itself, through Supabase Auth, only if the deletion goes through Auth's admin API; plan 354-02 checks which route produces the mail and uses that one (the Edge Function `contestant-admin` holds the secret key).

## Choices for the operator (defaults assumed)

- **Who may remove a factor.** Default: a project administrator, not an editor.
- **An account with entities in two projects.** Default: an administrator of either project may remove the factor, since the account is locked out of both; the audit line goes to the project that did it.
- **Set-up under `required` for existing contestants.** Default: asked at the next sign-in, no grace period; the setting's help text says so.

## Tests

Targeted browser tests on existing fixtures with `tests/tests/utils/totp.ts`: required set-up, optional, removal. Axe scan of the gate.
