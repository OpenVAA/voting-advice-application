---
phase: 261-global-contestant-users-audit
plan: 01
subsystem: research
tags: [multi-tenant, identity-provider, contestant, audit, findings]
requires: []
provides:
  - "IDP-01 findings document: the six answers of AUDIT § 12.4, the option table and one recommendation"
affects: [265, 272]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/research/multi-tenant/GLOBAL-CONTESTANT-USERS.md
  modified: []
decisions:
  - "Recommended option (a): a cross-project contestant home that walks each project's questions in turn; size M; priority next milestone. Accepted by the operator on 2026-12-13."
metrics:
  completed: 2026-12-13
  tasks: "3 of 3"
  files: 1
---

# Phase 261 Plan 01: Global contestant users audit Summary

A findings document that answers AUDIT § 12.4's six questions by citation and recommends option (a), a cross-project home that walks each project's questions in turn, over question linking and a shared question bank.

## Status

Tasks 1 and 2 are complete. Task 3, the operator's review, was given on 2026-12-13 (below), so IDP-01 is complete.

## Recommendation (as written in the document)

- **Recommended option:** (a) a cross-project contestant home that walks each project's questions in turn, with no change to the question or answer model.
- **Size:** M. Option (a) by itself is S; the home it stands on needs one migration for a cross-project list function, and "sign up once" needs one more function.
- **Priority:** next milestone, after v2.22. Not in the first multi-tenant release.
- **Order of building:** account reuse and sign up once (M, blocked on open question 1); the home (M, needs RES-06 and INFRA-04); answering (S).
- **Not recommended now:** (b) question linking, L; (c) shared question bank, L. A later, narrower (b) is described as a possible follow-up only.

## The operator's ruling at the checkpoint

Given 2026-12-13, in the operator's words:

> 1. Accept the recommended option and its timing, or pick another? => Yes
> 2. Session cookies [...] => Per host
> 3. Should joining an invitation account with a bank-ID account be added to the follow-up scope? => Yes, and perhaps separately also signing up to multiple projects with one id but we need to be careful with this (so that we can group projects for proposed shared registration, only allow same or stronger methods sign-ups to transfer between projects). In the follow-up, also include: shared election and constituency(groups) so that multiple projects may link to the same election definition (global); possibly shared nominations and candidate objects (meaning that entities could be global as well with answers filtered per project).

## The two criterion-2 verdicts

1. `identity_account_find` reaches one auth user whichever project asks: **Confirmed (Unobserved)**. The look-up takes a match value and a placeholder address; neither contains a project or a host. Tenant hosts do not exist on this branch yet, so "across hosts" was read as "whichever project the request names".
2. `identity_entity_find_or_create` gives that user one candidate per project with its own editor grant: **Confirmed (Unobserved)**. The registration key is user, project and entity type, so the same also holds for one organization per project.

## Findings the audit did not anticipate

- A candidacy reached by an emailed invitation does not join the bank-ID account: `claim_invitations` claims nothing for an identity-provider account, and the identity look-up never finds an account made by an emailed link. One person can hold two accounts.
- "Created on first visit by a signed-in user" is **Refuted (Unobserved)**: only the Edge Function creates a candidate, and only after a provider round trip.
- A `sign_in` request uses no project, so a person registered in project A who signs in on project B reaches the same account and sees "nothing to edit".
- The interchange keys the audit names are not on this branch. A question's `external_id` is unique only within one project.
- There is no answer or nomination deadline in the schema; the only lock is the per-project editing setting an administrator sets.
- A contestant's own answer write is recorded in no audit log.
- No column names a data controller, and the only recorded consent is the per-project terms acceptance, which only the person can read.
- The account keeps no time of identification and no verified name.

## Unobserved claims

The local database was not running (port 54322 refused the connection) and was not started, as the plan requires. Nothing was observed against a database.

- 79 verdicts are Confirmed (Unobserved): 74 numbered claims, 3 stated in prose, and the two headline verdicts.
- 1 is Refuted (Unobserved).
- 5 claims are Unobserved alone, because nothing in the tree can settle them: whether the user can change the metadata the invitation names go to; the provider's terms on reusing an identification; the stability of the provider's subject value across organisations; the browser's host-only rule for a cookie with no domain; the legal sufficiency of per-project consent.

## Answers to the open questions

None given yet; all seven are pending with the operator. The defaults the document assumed:

1. Reusing one identification for a second project under the provider's terms: assumed no.
2. Host-only or tenant-zone session cookies: assumed host-only.
3. Sharing a person's answers between projects of different accounts: assumed no.
4. Legal sufficiency of per-project consent: assumed necessary, sufficiency for legal review.
5. Joining an invitation account with a bank-ID account: assumed no.
6. Auditing a contestant's own answer writes: assumed no change.
7. How old a reused identification may be: not applicable while question 1 is no.

## Notes for Phases 265 and 272

**Phase 265 (RES-06).** The request-named project resolution should not assume the grant check is an admin's; a contestant's is "an editor grant on an entity of the project". It should hand the resolved project to every adapter the contestant routes build, and per-project settings, locales, overrides and branding should be loadable for a named project on a host that belongs to none. Nothing is built for contestants in that phase.

**Phase 272 (INFRA-04).** The flow-cookie choice (zone-scoped, or code exchange on the tenant host) is separate from the session cookie's scope and signs nobody in across hosts. A central callback that can also finish a sign-in for the central host itself makes the later home easier; one that can only return to tenant hosts makes it harder. The `sign_in` intent already needs no project. The session cookie is readable by script, so scoping it to the zone must be its own decision.

## Deviations from Plan

None in substance. Two notes:

- Task 2's verify command ends with a check that names an `origin/` ref; the plan's verdict-wording paragraph replaces it with `test -z "$(git log --oneline -1 -- <document>)"`, which was run and passed.
- Task 3 was not waited for, by instruction: the ruling is recorded above as pending.

## Verification

- Both tasks' automated checks passed: the eleven headings in order, the required citations, every `path:line` resolving to an existing file and line, exactly one "Recommended option:" line with "Size:" and "Priority:", 12 summary bullets, 365 lines.
- `git status --porcelain -- apps packages tests infra` is empty.
- STATE.md, ROADMAP.md and REQUIREMENTS.md are untouched, in `.planning/` and in the workstream.
- **No E2E run was made, and no unit test run.** The phase changes no product code, schema, test or fixture, so a run would be evidence of nothing; the roadmap's standing rules exempt this phase. There are no test-count deltas and no title pins. The last full run on record stays `tests/e2e-runs/242-full`, 1028/1028 at `32d4a3a23`.
- **Nothing was committed.** The findings document and this summary are untracked; the orchestrator commits them.

## Known Stubs

None. The document is complete as a findings document; it implements nothing by design.

## Self-Check: PASSED

- FOUND: `.planning/research/multi-tenant/GLOBAL-CONTESTANT-USERS.md`
- FOUND: `.planning/workstreams/multi-tenant/phases/261-global-contestant-users-audit/261-01-SUMMARY.md`
- No commit hashes to check: none were made, by instruction.
