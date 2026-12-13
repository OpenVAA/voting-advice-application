# Global contestant users: findings (IDP-01)

This document answers the six questions of AUDIT § 12.4 (requirement IDP-01). It was read on branch `feat/multi-tenant-foundations` at `da50782bf` on 2026-12-13. It implements nothing and decides nothing: the operator decides.

**How to read the verdicts.** Each claim carries a verdict: **Confirmed** (the cited code or SQL says so) or **Refuted** (the cited code says otherwise). The local database was not running when this was written (port 54322 refused the connection, and the stack was not started for this work). So no claim was seen happening against a database, and every verdict that rests on code also carries the tag **Unobserved**. A claim with no code in this repository to cite is marked **Unobserved** alone. Paths are relative to the repository root.

## Summary

- One account across projects: yes for bank-ID registrations. The account is found by the person's identity alone, with no project and no host in the look-up.
- Verdict 1, one identity reaches one account whichever project asks: Confirmed (Unobserved).
- Verdict 2, that account gets one candidate per project, each with its own editor grant: Confirmed (Unobserved). The same holds per entity type, so also one organization per project.
- A candidacy reached by an emailed invitation does not join the bank-ID account. The two routes give the same person two accounts today.
- Signing up once: does not exist. A later project's candidate is created only after a new bank-ID round trip on that project.
- A cross-project home: does not exist. Every list of "my entities" needs a project, and a sign-in on one host is not a sign-in on another.
- Answering several projects at once: there is no shared question identity. Question ids, types and choices belong to one project, and the interchange keys named in the audit are not on this branch.
- Profile: names and image live on each project's candidate row. A shared profile would be a model change; copying values when a candidate is created is not.
- Privacy: terms acceptance is per person and project and only the person can read it. Nothing in the data model names a data controller or records any other consent.
- Recommended: option (a), a home that lists the person's candidacies and walks each project's questions in turn. Size M, priority next milestone.
- Options (b) and (c) are not recommended now. (b) may follow later, limited to projects of one account and only with the person's consent per project.
- 79 verdicts are Confirmed (Unobserved): 74 numbered claims, 3 stated in prose and the two headline verdicts. 1 is Refuted (Unobserved) and 5 claims are Unobserved alone. None was observed against a database.

## Recommendation

Recommended option: (a) a cross-project contestant home that walks each project's questions in turn, with no change to the question or answer model.

Size: M (option (a) by itself is S; the home it stands on needs one migration for a cross-project list function, and "sign up once" needs one more function)

Priority: next milestone (after v2.22; not in the first multi-tenant release)

Reasons:

1. The account half already works: one identity reaches one account, and each project gets its own candidate and grant (section 1). So the value that is missing is a place to see them together, not a new model.
2. Every protection a project has today is tied to that project's own candidate row: the editing lock, the confirmation flag, the name freeze, the answer validation and the version check (section 4). Option (a) writes each project's answers through the same call as today, so none of these has to be re-proven.
3. There is nothing to link questions by. Question ids are per project, the external id is unique only inside one project, and the interchange keys are not on this branch (section 4). Option (b) would first have to invent that identity.
4. A contestant's own answer write is recorded in no audit log today (section 4). Option (b) would make one click write into several projects with no record in any of them, which each project's administrators would reasonably object to.
5. Projects may belong to different accounts, and nothing in the model names a controller or records consent to share (section 6). Option (a) moves no data between projects, so it raises no sharing question beyond showing the person their own list.
6. The home depends on work this milestone is doing anyway: the request-named project (RES-06) and the central callback (INFRA-04). Building it before those land would mean building it twice.

What the recommendation leaves out, on purpose: copying or linking answers between projects (option (b)); a shared question bank (option (c)); joining an invitation account with a bank-ID account; a shared profile; any change to the session cookie's scope.

Suggested order of building, each piece useful without the next:

1. **Account reuse and sign up once.** A server-side way to create a later project's candidate for an account that has already identified itself, under that project's own registration rules. Size M (one migration). Blocked on open question 1.
2. **The home.** A function that lists the caller's own candidacies across projects, and contestant routes on the central host that take the project from the request. Size M (one migration). Needs RES-06 and INFRA-04.
3. **Answering.** The home links into each project's existing question pages, one project after another, with a combined progress view. Size S (no schema change).

A possible later stage, not recommended now: option (b) restricted to projects of one account, where an administrator links two questions of the same type and choices, the person opts in per project, and each project's write is judged alone.

## Operator ruling (2026-12-13)

- **Accepted:** option (a), the cross-project contestant home, for the milestone after v2.22.
- **Session cookies:** per host.
- **Added to the follow-up:** joining an invitation-made account with a bank-ID account.
- **Perhaps, separately and with care:** signing up to several projects with one identification. Projects are grouped for a proposed shared registration, and a sign-up transfers between projects only when it was made by the same or a stronger method.
- **Also in the follow-up:** shared election and constituency (group) definitions that several projects link to, held globally; and possibly shared nominations and candidates, meaning global entities with answers filtered per project. The second reopens option (c)'s ownership question in this document's section 4 and needs its own audit first.

## 1. One account across projects

**Conclusion.** One bank-ID identity resolves to one account whichever project asks, and that account gets its own candidate and its own editor grant in each project. Both halves of the expectation in AUDIT § 12.4 item 1 agree with the tree. One thing the audit does not say: a candidacy reached by an emailed invitation lands in a different account.

**(i) Does `identity_account_find` reach one auth user across tenant hosts? Confirmed (Unobserved).** The look-up takes the identity's match value and a placeholder address and nothing else. Neither is built from the project or the host. Tenant hosts do not exist yet on this branch, so "across hosts" is read here as "whichever project the request names".

| # | Claim | Verdict | Where |
|---|---|---|---|
| 1.1 | `identity_account_find` takes two arguments, a match value and a placeholder address, and reads no project and no host | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1377-1401` |
| 1.2 | `private.identity_match_values` holds one row per account, keyed by the user id | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1306-1309` |
| 1.3 | That table is fed by a trigger on `auth.users`, from the account's app metadata | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1329-1352` |
| 1.4 | The match value is the provider's `sub` claim, for both providers | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/claimConfig.ts:43`, `apps/supabase/supabase/functions/identity-callback/claimConfig.ts:48`, `apps/supabase/supabase/functions/identity-callback/claimConfig.ts:87` |
| 1.5 | The placeholder address is the match value on one fixed domain; it contains no project and no host | Confirmed (Unobserved) | `apps/supabase/supabase/functions/_shared/placeholderEmail.ts:12`, `apps/supabase/supabase/functions/_shared/placeholderEmail.ts:22-24` |
| 1.6 | The Edge Function looks the account up from those two values only; the request's project is used for the entity-type rule and the entity, not for the account | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:115`, `apps/supabase/supabase/functions/identity-callback/index.ts:176-178`, `apps/supabase/supabase/functions/identity-callback/index.ts:190-191`, `apps/supabase/supabase/functions/identity-callback/index.ts:221-224` |
| 1.7 | The project is named by the request, not by the function's environment | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:22-24`, `apps/supabase/supabase/functions/identity-callback/requestContract.ts:82-101` |
| 1.8 | A request with the intent `sign_in` signs in the identity's existing account and uses no project at all | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:164-173`, `apps/supabase/supabase/functions/identity-callback/signIn.ts:34-43` |

A consequence of 1.8: a person registered in project A who chooses "sign in" on project B is signed in to the same account and finds nothing to edit there, because the entity list is per project (section 3) and the root page shows the "nothing to edit" view for an empty list (`apps/frontend/src/routes/contestant/(protected)/+page.server.ts:36`).

One condition sits outside the tree. The provider's own documentation, as quoted in the code, says Signicat's `sub` is stable per person for one Signicat organisation (`apps/supabase/supabase/functions/identity-callback/claimConfig.ts:38`). One shared client for every project, as ruled, keeps it stable. A second client under another organisation would give the same person a second account. This rests on the provider's documentation and not on anything in the tree: Unobserved.

**(ii) Does `identity_entity_find_or_create` give that user one candidate per project with its own editor grant? Confirmed (Unobserved).** The registration is keyed by user, project and entity type, so the same account gets a separate candidate in each project, and could also hold one organization in each.

| # | Claim | Verdict | Where |
|---|---|---|---|
| 1.9 | `private.identity_registrations` has the primary key `(user_id, project_id, entity_type)` | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1278-1285` |
| 1.10 | The function locks the account's row before it reads or writes anything | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1469-1472` |
| 1.11 | The registration is read by user, project and type, and inserted with a conflict target on the same three columns | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1503-1515` |
| 1.12 | A new candidate is written into the named project with the provider's names and `confirmed = true` | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1519-1520` |
| 1.13 | A new organization is written unconfirmed and without a name | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1522-1523` |
| 1.14 | The grant written is `(entity, <type>, <new id>, editor)` for the user | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1526-1527` |
| 1.15 | `found`, `gone` and `created` are decided from the registration of this one project: an account with no registration in project B is answered `created` there, whatever it holds in project A | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1410-1413`, `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1509-1529`, `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1539-1564` |
| 1.16 | The one-editor index is on the candidate's id only. It limits a candidate to one editor; it does not limit a user to one candidate | Confirmed (Unobserved) | `apps/supabase/supabase/schema/300-auth-tables.sql:35-40` |
| 1.17 | The token's `grants` claim lists every grant of the user and carries no project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/301-auth-functions.sql:65-90` |
| 1.18 | The Contestant App's entry gate matches scope, role and entity type, not the target. A candidate's editor in project A passes the gate on any project | Confirmed (Unobserved) | `apps/frontend/src/lib/auth/roles.ts:14-23`, `apps/frontend/src/lib/auth/roles.ts:80-82` |
| 1.19 | What the person may then see is decided per project, by the entity list read with the project's id | Confirmed (Unobserved) | `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts:102-109`, `apps/supabase/supabase/schema/503-entity-rpcs.sql:234-268` |

**How nominations follow.** The function writes the entity and the grant and no nomination (1.12 to 1.14). A nomination is a row of one project that names a candidate and an election of that project (`apps/supabase/supabase/schema/104-nominations.sql:13-15`, `apps/supabase/supabase/schema/104-nominations.sql:37`, `apps/supabase/supabase/schema/104-nominations.sql:51`), written afterwards by the candidate's editor through `set_entity_nominations` (`apps/supabase/supabase/schema/503-entity-rpcs.sql:1535-1540`) and confirmed by that project's administrators (`apps/supabase/supabase/schema/104-nominations.sql:59-60`). Confirmed (Unobserved). So nominations are per project and hang on the per-project candidate; nothing about them is at account level.

**How the organization type follows.** The same key and the same function serve it (1.9, 1.13). An organization may have several editors, because the one-editor index covers candidates only (`apps/supabase/supabase/schema/300-auth-tables.sql:35-40`). Confirmed (Unobserved).

**Invitations do not join the bank-ID account.**

| # | Claim | Verdict | Where |
|---|---|---|---|
| 1.20 | `claim_invitations` trusts the caller's own confirmed address and claims nothing for an account whose app metadata names an identity provider | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1673-1684` |
| 1.21 | The identity look-up matches a match value or a placeholder address, so it never finds an account that was made by an emailed link | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1382-1400` |
| 1.22 | A second user's editor grant on a candidate is skipped with `candidate_has_editor` | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1712-1720` |

So a person invited by email in project A and registered by bank ID in project B holds two accounts, and "one global account" is true only for candidacies made through the identity provider.

**The shared-provider ruling.** One client, issuer and key set are read from the function's environment, with no project in the read (`apps/supabase/supabase/functions/identity-callback/index.ts:98`, `apps/supabase/supabase/functions/identity-callback/index.ts:306-313`). Whether a project accepts bank-ID registration is that project's setting: `identity_provider_entity_types` answers the entity types whose `contestantApp.servedEntityTypes` entry lists the `identity_provider` mode, and none while the project's Contestant App is closed or its editing is locked (`apps/supabase/supabase/schema/301-auth-functions.sql:1155-1162`, `apps/supabase/supabase/schema/301-auth-functions.sql:1089-1104`, `packages/app-shared/src/settings/contestantAppSettings.ts:17-21`). Confirmed (Unobserved). The ruling "one shared provider, enabled per project" is already how the code is shaped.

## 2. Signing up once

**Conclusion.** It does not exist. A later project's candidate is created only by the Edge Function, and the Edge Function runs only after a new bank-ID round trip. A signed-in user who opens a second project gets no candidate there. The audit's statement that "each project's registration runs its own bank-ID round trip" agrees with the tree.

| # | Claim | Verdict | Where |
|---|---|---|---|
| 2.1 | "A later project's candidate is created on first visit by a signed-in user" | Refuted (Unobserved): the protected layout only lists the user's entities and creates nothing; an empty list shows "nothing to edit" | `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts:102-115`, `apps/frontend/src/routes/contestant/(protected)/+page.server.ts:17-37` |
| 2.2 | The Edge Function is the only caller of `identity_entity_find_or_create` (searched `apps/`, `packages/` and `tests/` for the name, outside tests and generated types) | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:221` |
| 2.3 | Only the service role may execute it | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1606-1632` |
| 2.4 | The Edge Function answers only a caller with the server's secret and needs an ID token in the body | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:88-95`, `apps/supabase/supabase/functions/identity-callback/index.ts:112-113` |
| 2.5 | The frontend calls it only from the provider's callback, after the code has been exchanged for a token | Confirmed (Unobserved) | `apps/frontend/src/routes/api/oidc/callback/+server.ts:98-104`, `apps/frontend/src/routes/api/oidc/callback/+server.ts:229-235` |
| 2.6 | The flow starts at the authorize route, which checks the project's registration settings and sends the browser to the provider | Confirmed (Unobserved) | `apps/frontend/src/routes/api/oidc/authorize/+server.ts:53-58` |
| 2.7 | The registration page itself only checks that the project offers a registration mode | Confirmed (Unobserved) | `apps/frontend/src/routes/contestant/register/+page.server.ts:11-14` |
| 2.8 | The "another identity" refusal (`42501`) compares the account's stored match value with the one presented. No project is part of the comparison, so the binding is per account and holds across projects | Confirmed (Unobserved) | `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1484-1491` |
| 2.9 | The account keeps only the provider, the name of the matched claim and its value. It keeps no time of identification and no verified name | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/appMetadata.ts:28-32`, `apps/supabase/supabase/functions/identity-callback/appMetadata.ts:42-55` |

**What "sign up once" would take.** A new server-side path that, for a signed-in account already bound to an identity, creates the registration, the candidate and the grant in a named project, without a new token. It would have to keep two conditions:

- **Each project's registration rules.** The same check the Edge Function makes first: the project must allow the identity provider's mode for the type, its Contestant App must be open and its editing must not be locked (`apps/supabase/supabase/schema/301-auth-functions.sql:1155-1162`, `apps/supabase/supabase/schema/301-auth-functions.sql:1093`).
- **The one-identity binding.** The path may serve only an account that already holds a match value, and must never bind or change one (2.8).

Two further points follow from the reading:

- **Where the verified name comes from.** Today a candidate is written confirmed because the provider has just vouched for the names (`apps/supabase/supabase/schema/506-invitation-rpcs.sql:1415`). Without a new token there is no fresh name. The only verified copy is a confirmed candidate row the same identity registered in another project (2.9). The names sent with the account's invitation go to the user's own metadata (`apps/supabase/supabase/functions/identity-callback/index.ts:196-200`); whether the user can change that metadata is the auth service's behaviour and was not checked here: Unobserved.
- **How old the identification may be.** Nothing records when the person last identified (2.9), so a rule such as "within the last year" cannot be asked of today's data.

Whether the provider's terms allow one identification to be reused for a registration in a second project, possibly under a different controller, is not answerable from the tree: Unobserved. It is open question 1.

## 3. A cross-project contestant home

**Conclusion.** There is no way today to list a person's candidacies across projects, and a sign-in on one host does not carry to another. A home on the central host is possible, but it needs a new list function, contestant routes that take the project from the request, and a decision on how the person becomes signed in on that host.

**The list.**

| # | Claim | Verdict | Where |
|---|---|---|---|
| 3.1 | `get_user_entities` requires a project and returns the caller's candidates and organizations in that project only (names, short name, image, colour, confirmed) | Confirmed (Unobserved) | `apps/supabase/supabase/schema/503-entity-rpcs.sql:220-268` |
| 3.2 | The helper it reads the grants through also requires a project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/301-auth-functions.sql:890-908` |
| 3.3 | No function lists a caller's entities without a project. Searched the schema for every `public.get_*` and `public.list_*` function: the only ones without a project argument are `get_localized` and `get_caller_account_state`, and neither lists entities | Confirmed (Unobserved) | `apps/supabase/supabase/schema/503-entity-rpcs.sql:290-297`, `apps/supabase/supabase/schema/010-utility-functions.sql:29` |
| 3.4 | The token lists the entity grants with their target ids but does not say which project an entity is in | Confirmed (Unobserved) | `apps/supabase/supabase/schema/301-auth-functions.sql:1175-1181` |

A cross-project variant would read the caller's own entity-scope editor grants, joined to the candidate and organization tables for the card data and to `projects` for the project's name, and answer for the signed-in caller alone. Multi-tenant mode runs on Supabase only (ruling 7), so no other data adapter needs this read.

**The session.** This is the question the operator must see plainly.

| # | Claim | Verdict | Where |
|---|---|---|---|
| 3.5 | The session cookies are written with `httpOnly: false` and `path: '/'` and no `domain` option | Confirmed (Unobserved) | `apps/frontend/src/lib/supabase/server.ts:23-26` |
| 3.6 | The browser client is created with no cookie options. A search of `lib/supabase`, `lib/cookies`, `hooks.server.ts` and `routes/api/oidc` for `domain` and `cookieOptions` found no option being set | Confirmed (Unobserved) | `apps/frontend/src/lib/supabase/browser.ts:13-17` |
| 3.7 | The bank-ID flow cookies and the arrival marker are `httpOnly`, ten minutes long, and also carry no `domain` | Confirmed (Unobserved) | `apps/frontend/src/lib/cookies/index.ts:43-49`, `apps/frontend/src/routes/api/oidc/authorize/+server.ts:66-76`, `apps/frontend/src/routes/api/oidc/callback/+server.ts:247` |

A cookie with no domain belongs to the one host that set it. That is the browser's rule and was not seen in a browser here: Unobserved. So a person signed in on one tenant host is not signed in on another tenant host, nor on the central host. This agrees with the audit ("host-only cookies").

The two choices, set out without choosing for INFRA-04:

- **Host-only cookies (today).** Each host signs in separately. A home on the central host needs its own sign-in there, or a hand-off from the tenant host (a short-lived token the central host verifies, like the one the callback already uses). A compromised or careless tenant site can reach only its own visitors' sessions.
- **Cookies scoped to the tenant zone.** One sign-in covers every tenant host and the central host inside the zone. The cost: the session cookies are readable by script (3.5), and one session reaches every project the person holds a grant in. So a script on any tenant subdomain could read a session that opens the person's candidacies in every other project. Making the cookies `httpOnly` first would change two payload filters the code names (`apps/frontend/src/lib/supabase/server.ts:11`).

**A home on the central host.** By ruling 1 the central host "may later serve multi-project contestant apps too", and by RES-06 the project is then named by the request and used only after the signed-in user's grants are checked against it. What the contestant routes read from the deployment's one project today, and would have to take from the request instead:

| # | Claim | Verdict | Where |
|---|---|---|---|
| 3.8 | Every adapter takes its project from the environment variable when it is built | Confirmed (Unobserved) | `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts:29-39`, `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts:94-96` |
| 3.9 | The server hook publishes that same project on every page | Confirmed (Unobserved) | `apps/frontend/src/hooks.server.ts:56`, `apps/frontend/src/hooks.server.ts:108` |
| 3.10 | The contestant reads pass that project: the entity list, one entity's data, the project grants, the invitation claim and the terms acceptance | Confirmed (Unobserved) | `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:535`, `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:594`, `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:395`, `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:402`, `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:433` |
| 3.11 | The writer refuses an entity whose row belongs to another project than the adapter's | Confirmed (Unobserved) | `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:599-605` |
| 3.12 | The protected layout reads the project's settings for the editing lock and the served entity types | Confirmed (Unobserved) | `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts:93-98`, `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts:106`, `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts:151-153` |
| 3.13 | The contestant context reads the same settings through the app context, for the editing lock | Confirmed (Unobserved) | `apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts:156-157`, `apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts:172` |
| 3.14 | The entity routes name an entity type and an entity id and no project | Confirmed (Unobserved) | `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts:36-47` |

So on a host that belongs to no project, each of 3.8 to 3.13 must receive the project the request names. Per-project settings, the locale subset, the translation overrides and the branding would be loaded for the named project on each request, not once for the host. RES-01 says deployment hosts answer 404 for every contestant route in this milestone, so the home is follow-up work.

## 4. Answering several projects at once

**Conclusion.** There is no shared question identity, and every protection a project has is enforced on that project's own candidate row. Walking each project's questions in turn, option (a), keeps all of them as they are. Linking, option (b), needs a new identity for questions and new answers to "what if one project refuses". A shared bank, option (c), changes who owns a project's questions.

**The facts.**

| # | Claim | Verdict | Where |
|---|---|---|---|
| 4.1 | A question is a row of one project with its own id | Confirmed (Unobserved) | `apps/supabase/supabase/schema/103-questions.sql:122-124` |
| 4.2 | Answers are stored on the candidate (or organization) row, keyed by question id | Confirmed (Unobserved) | `apps/supabase/supabase/schema/102-entities.sql:70-71`, `apps/supabase/supabase/schema/105-answers.sql:3` |
| 4.3 | `validate_answers_jsonb` looks each answered question up inside the entity's own project and refuses one it does not find there | Confirmed (Unobserved) | `apps/supabase/supabase/schema/105-answers.sql:56-64` |
| 4.4 | It then checks the value against that question's type, choices and custom data | Confirmed (Unobserved) | `apps/supabase/supabase/schema/105-answers.sql:66-71` |
| 4.5 | A question's `external_id` is optional and unique only within one project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/103-questions.sql:163`, `apps/supabase/supabase/schema/500-external-id.sql:48-50` |
| 4.6 | The interchange keys the audit names are not on this branch. A search for "interchange" in the schema, `packages/` and the frontend source found one unrelated comment | Confirmed (Unobserved) | `apps/supabase/supabase/schema/505-question-rpcs.sql:17` |

So the audit's statement "there is no shared question identity today" agrees with the tree, and the one existing candidate for a link key, `external_id`, would only work by a convention that two projects' importers chose the same text.

**What makes a project independent, and where it is enforced.**

| # | Mechanism | Verdict | Where |
|---|---|---|---|
| 4.7 | The editing lock is a setting of each project, `access.contestantEditing`, with three states: open, nominations locked, locked | Confirmed (Unobserved) | `apps/supabase/supabase/schema/301-auth-functions.sql:697-725` |
| 4.8 | While locked, `upsert_answers` refuses the entity's own editor before any row is written (`OV002`) | Confirmed (Unobserved) | `apps/supabase/supabase/schema/503-entity-rpcs.sql:876-886` |
| 4.9 | The candidate's own update policy also requires the project not to be locked | Confirmed (Unobserved) | `apps/supabase/supabase/schema/302-rls.sql:654-686` |
| 4.10 | Each write carries the row's version; a stale version or a refused row is reported by `private.entity_write_refused` (`OV007`, `42501`) | Confirmed (Unobserved) | `apps/supabase/supabase/schema/503-entity-rpcs.sql:798-826`, `apps/supabase/supabase/schema/503-entity-rpcs.sql:925-927` |
| 4.11 | The confirmed flag is per entity row and only a holder of `entity.confirm` may change it | Confirmed (Unobserved) | `apps/supabase/supabase/schema/102-entities.sql:66-67`, `apps/supabase/supabase/schema/011-validation-functions.sql:806-811` |
| 4.12 | A confirmed entity's names are frozen for its editor; the freeze does not fire for an answer write | Confirmed (Unobserved) | `apps/supabase/supabase/schema/011-validation-functions.sql:813-827`, `apps/supabase/supabase/schema/102-entities.sql:85-91` |
| 4.13 | There is no answer or nomination deadline in the schema. A search of the table files for `deadline`, `closes_at`, `locked_at` and `lock` found only the editing setting; an election holds two dates and no closing time | Confirmed (Unobserved) | `apps/supabase/supabase/schema/101-elections.sql:24-26`, `apps/supabase/supabase/schema/106-app-settings.sql:69-77` |
| 4.14 | A draft question takes no answers (`OV011`), per project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/105-answers.sql:51-54` |
| 4.15 | Question types are a fixed list of ten; choices and their ids, and a number question's range, are stored on each question | Confirmed (Unobserved) | `apps/supabase/supabase/schema/000-enums.sql:13-24`, `apps/supabase/supabase/schema/103-questions.sql:139-147` |
| 4.16 | Every audit row belongs to one project and one entity and names an acting administrator | Confirmed (Unobserved) | `apps/supabase/supabase/schema/110-admin-audit-log.sql:8-15` |
| 4.17 | A contestant's own answer write is not audited at all. A row is written only when the caller is not the entity's editor and administers the project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/503-entity-rpcs.sql:938-942`, `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql:45-48` |
| 4.18 | The audit log is read by the administrators of the row's project only | Confirmed (Unobserved) | `apps/supabase/supabase/schema/302-rls.sql:1587-1594` |

Because of 4.13, "deadline" below means the moment a project's administrator sets the editing lock; nothing closes by the clock.

**The options.** These are AUDIT § 12.4 item 4's, unchanged. Size scale: S = one phase with no schema change; M = one to two phases with one migration; L = three or more phases, or a change to the question or answer model.

| | (a) Walk each project's questions in turn | (b) Link questions; one answer written to every linked project | (c) A shared question bank owned at account level |
|---|---|---|---|
| What it is | The home lists the person's candidacies and opens each project's own question pages one after another | Questions of different projects are tied by a link table or a shared key. One call writes the answer to each linked project's candidate | Questions live once, above the projects. Projects use them; an answer is given once |
| Model change | None to questions or answers. One read function for the list (section 3) | A new link table or key, a new write function, and a rule for who may link | Questions move out of the project: `project_id` on questions (4.1), the per-project validation (4.3) and the per-project external id (4.5) all change |
| One target project is locked or read-only | Nothing new. That project's pages show its own lock; the others are unaffected (4.7 to 4.9) | Must be decided. Each target has its own lock (4.8) and its own row version (4.10), so one call can meet "written" in A and "refused" in B | A locked project would have to keep a frozen copy of the shared answer, which the model does not have |
| Linked questions differ in type, scale or choices | Cannot happen. Each answer is given to one project's own question | The link must be refused or the write refused. Choice ids are per question (4.15), so even two five-step scales need matching ids or a mapping | Cannot differ by design, which is the cost: a project can no longer shape its own question |
| Confirmation and the name freeze | Untouched. Answers never enter the freeze (4.12) | Untouched for answers. A project that has not confirmed the candidate would still receive answers, as it does today | Confirmation stays per entity, but there would be answers that belong to no one project's candidate |
| Audit log | As today: the person's own writes are not audited (4.17); an administrator acting for a candidate is audited in that project | A write that reaches project B from a page of project A is recorded nowhere unless that is built. The actor would be the contestant, whom the log's writer refuses today (4.17) | The log requires a project on every row (4.16). A write to a shared answer fits no row |
| Consent and controller (section 6) | No data moves between projects. The person sees only their own list | One project's answer becomes another project's data. Needs the person's consent per project, and a rule for projects of different accounts | All answers sit above the projects. Every project's controller would be reading data held at a level the model gives no controller to |
| Needs from the central host and RES-06 | The home and the request-named project for contestant routes (section 3) | The same, plus a page that shows linked questions from several projects at once, with each project's texts and locales | The same, plus settings and wording that belong to no project |
| Size | S by itself; M with the list function it needs | L: a new identity for questions, a new multi-target write and consent records | L: changes the question and answer model |

**Main risk of each.**

(a) The risk is that it disappoints: a person with five candidacies still answers five question sets. It is also only as good as the home, which waits on the session decision (section 3). It carries no risk to any project's data.

(b) The risk is the partial write, and it must be stated outright: **if project B refuses (locked, a stale version, a type mismatch), does the write to project A stand, and what does the person see?** If the write is all-or-nothing, project B's lock stops the person answering in project A, and one project's administrator has reached into another's. If each target is judged alone, the person's answers silently differ between projects unless the page reports each project's outcome by name. The second is the only reading that keeps projects independent, and it needs an interface that today's single-entity write does not have (4.10). A second risk: the write lands in a project whose pages the person has not opened, where no audit row records it (4.17).

(c) The risk is to ownership. A project today owns its questions outright: its administrators write, draft, retype and delete them, and answers follow (4.3, 4.14). A bank at account level takes that away for every shared question. It also cannot span projects of different accounts at all, since it would be owned by one account (`apps/supabase/supabase/schema/100-tenancy.sql:16-18`), and those are exactly the projects most likely to have different controllers.

## 5. Shared or per-project profile

**Conclusion.** The name and the image are per project today, and each project freezes and reviews them by itself. A shared profile would be a model change that cuts across that. Copying values into a new candidate when it is created is a convenience that fits the per-project freeze.

| # | Claim | Verdict | Where |
|---|---|---|---|
| 5.1 | A candidate's first name, last name and image are columns of its own row, which belongs to one project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/102-entities.sql:47-51`, `apps/supabase/supabase/schema/102-entities.sql:58-59` |
| 5.2 | Once the row is confirmed its editor can no longer change the names or the short name (`OV001`) | Confirmed (Unobserved) | `apps/supabase/supabase/schema/011-validation-functions.sql:813-827`, `apps/supabase/supabase/schema/102-entities.sql:86-91` |
| 5.3 | A name-change request is a row of one project about one entity, decided by that project's administrators | Confirmed (Unobserved) | `apps/supabase/supabase/schema/111-contestant-requests.sql:8-15`, `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql:142-147` |
| 5.4 | At bank-ID registration the provider's names are written to the new candidate, already confirmed | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/index.ts:221-226`, `apps/supabase/supabase/schema/506-invitation-rpcs.sql:1519-1520` |
| 5.5 | At account level only the identity is kept: provider, matched claim and its value. The personal identity code and the birth date are removed | Confirmed (Unobserved) | `apps/supabase/supabase/functions/identity-callback/appMetadata.ts:12`, `apps/supabase/supabase/functions/identity-callback/appMetadata.ts:28-32` |

The audit's two statements on this item (names frozen per entity, name-change requests per entity) agree with the tree.

What follows:

- **Names.** For bank-ID candidates the name is the provider's in every project and is frozen in each (5.2, 5.4). It is already "shared" in effect, and stays correct per project because each project's administrators can still approve a change for their own row (5.3). A shared name would let an approval in project A change what project B has confirmed.
- **Image and other profile fields.** These are free to edit per project while editing is open. Copying them from another of the person's candidates when a new one is created, or on request, needs no model change. It is a disclosure between projects, so it needs the person's action each time (section 6). How images are stored per project was not examined here.
- **Verdict.** A shared profile is a model change and fits the freeze badly. Copy-on-create is a convenience and fits it.

## 6. Privacy and consent

**Conclusion.** The only consent the model records is the terms acceptance, which is per person and project and visible to the person alone. Nothing names a data controller. A cross-project feature would newly tell one project that the person stands in another, so any copying between projects needs the person's own action per project, and the home must show a project's row to that person only.

| # | Claim | Verdict | Where |
|---|---|---|---|
| 6.1 | A terms acceptance is keyed by user and project; one project's acceptance is not another's | Confirmed (Unobserved) | `apps/supabase/supabase/schema/304-terms-of-use-acceptances.sql:12-17` |
| 6.2 | Only the accepting user can read or record it. No administrator can | Confirmed (Unobserved) | `apps/supabase/supabase/schema/304-terms-of-use-acceptances.sql:33-49`, `apps/supabase/supabase/schema/304-terms-of-use-acceptances.sql:29` |
| 6.3 | The Contestant App reads the acceptance for its own project only | Confirmed (Unobserved) | `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:432-435` |
| 6.4 | A project's administrators see an editor account's identifier masked | Confirmed (Unobserved) | `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql:261`, `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql:467` |
| 6.5 | They can reveal it in full for an editor of an entity of their project; an audit row is written first, in that project | Confirmed (Unobserved) | `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql:544-566` |
| 6.6 | An account has a name and a project has an account; no column names a data controller, a privacy contact or an agreement | Confirmed (Unobserved) | `apps/supabase/supabase/schema/100-tenancy.sql:4-10`, `apps/supabase/supabase/schema/100-tenancy.sql:16-27` |
| 6.7 | The schema records no other consent. A search of the schema for "consent" found nothing | Confirmed (Unobserved) | `apps/supabase/supabase/schema/304-terms-of-use-acceptances.sql:3` |

The audit's statement that terms acceptance is already per project agrees with the tree. Its point that each project may have a different controller (§ 7 item 7) has no counterpart in the data model (6.6).

One thing is already shared today. The identifier is the account's, so it is the same value in every project the person stands in (1.2). Administrators of two projects who each reveal it (6.5) could match the same person across projects. With one shared account this cannot be avoided; it should be known.

**What crossing projects would newly disclose.**

- That the same person stands in another project. Today no project is told this.
- Any answer or profile field copied from one project into another.

**Consent points a cross-project feature needs.**

- The home shows the person's own list to the person only. The list function must answer for the signed-in caller and nobody else, administrators included.
- Sign up once: before a candidate is created in project B from an identity proven in project A, the person asks for it in project B and accepts project B's terms, as today's gate requires per project (6.1, 6.3).
- Copying an answer or a profile field from A to B: the person's own action each time, in B. Nothing is copied by default.
- Linking (option (b)): consent per project and per link, recorded somewhere an administrator of that project can rely on. No such record exists (6.7).

Whether per-project consent of this kind is legally sufficient, especially between projects of different accounts, is not a code finding: Unobserved. It is open question 4.

## What this needs from Phases 265 and 272

Requirement-level notes only. Nothing here is a design.

**Phase 265 (RES-06, the request-named project).**

- The resolution should take a project named by the request and a check of the signed-in user's grants against it, and should not assume the check is "an admin grant reaches the project". A contestant's check is "the caller holds an editor grant on an entity of the project" (3.2).
- It should hand the resolved project to every adapter the contestant routes build (3.8, 3.10), so that no contestant code reads the environment's project. The writer's own cross-project guard (3.11) then compares against the request's project.
- Per-project settings, locale subset, overrides and branding should be loadable for a named project on a host that belongs to none.
- Nothing needs to be built for contestants in that phase. RES-01 keeps contestant routes at 404 on deployment hosts in this milestone.

**Phase 272 (INFRA-04, the central bank-ID callback).**

- Its choice between zone-scoped flow cookies and keeping the code exchange on the tenant host concerns the ten-minute, `httpOnly` flow cookies (3.7). It is a separate decision from the session cookie's scope (3.5). Choosing zone scope for the flow cookies does not sign anyone in across hosts.
- Keeping the session host-only leaves the home needing its own sign-in on the central host. If the central callback can also finish a sign-in for the central host itself (not only return to a tenant host), the home gets that for free. A callback that can only return to tenant hosts makes the home harder.
- The `sign_in` intent already needs no project (1.8), so a sign-in started on the central host fits the function as it is. A registration always needs a project.
- If the session cookie is ever scoped to the zone, the script-readable cookie (3.5) becomes a cross-tenant exposure. That decision should not be taken as a side effect of the flow-cookie choice.

## Open questions for the operator

Each is a question the code cannot answer. The default is what this document assumed.

1. **May one bank-ID identification be reused to register the person in a second project without a new round trip, under the provider's terms?** Default assumed: no. Each project keeps its own round trip until the provider's terms are checked. This blocks "sign up once" only, not the home.
2. **Host-only or tenant-zone session cookies?** Default assumed: host-only, as today. The home then signs the person in on the central host separately.
3. **May projects under different accounts ever share a person's answers or profile?** Default assumed: no. Any later linking is limited to projects of one account.
4. **Is consent given per project, by the person's own action, legally sufficient for copying data between projects?** Default assumed: it is necessary; its sufficiency is for legal review.
5. **Should a person's two accounts (one made by an emailed invitation, one by bank ID) ever be joined?** Default assumed: no. The home lists only what the signed-in account holds.
6. **Should a contestant's own answer writes be audited once one person can write in several projects?** Default assumed: no change. Option (a) writes exactly as today.
7. **How old may an identification be when it is reused?** Default assumed: not applicable while question 1 is "no". If it becomes "yes", the time of identification must first be recorded, which it is not today.

## Evidence index

Every file cited above, with what was read there. All were read on `da50782bf`; none was run.

| File | What was read |
|---|---|
| `apps/supabase/supabase/schema/506-invitation-rpcs.sql` | `identity_registrations`, `identity_match_values` and its trigger, `identity_account_find`, `identity_entity_find_or_create`, the service-role privilege block, `claim_invitations` |
| `apps/supabase/supabase/schema/300-auth-tables.sql` | `grants` and the one-editor-per-candidate index |
| `apps/supabase/supabase/schema/301-auth-functions.sql` | the access-token hook, `project_contestant_editing`, `caller_entity_ids`, the registration-mode rule, `identity_provider_entity_types`, `get_user_project_grants` |
| `apps/supabase/supabase/schema/302-rls.sql` | the candidate's own update policy, the audit log's read policy |
| `apps/supabase/supabase/schema/503-entity-rpcs.sql` | `get_user_entities`, `get_caller_account_state`, `entity_write_refused`, `upsert_answers`, the signature of `set_entity_nominations` |
| `apps/supabase/supabase/schema/102-entities.sql` | the candidate columns, the confirmed flag, the answers column, the freeze trigger |
| `apps/supabase/supabase/schema/011-validation-functions.sql` | `enforce_entity_immutability` |
| `apps/supabase/supabase/schema/103-questions.sql` | the question table: id, project, type, choices, custom data, external id |
| `apps/supabase/supabase/schema/105-answers.sql` | `validate_answers_jsonb` |
| `apps/supabase/supabase/schema/500-external-id.sql` | the per-project unique index on a question's external id |
| `apps/supabase/supabase/schema/505-question-rpcs.sql` | the one match of the "interchange" search |
| `apps/supabase/supabase/schema/000-enums.sql` | the question types |
| `apps/supabase/supabase/schema/101-elections.sql` | the election's date columns |
| `apps/supabase/supabase/schema/104-nominations.sql` | the nomination's project, candidate, election and confirmed columns |
| `apps/supabase/supabase/schema/106-app-settings.sql` | how the editing setting is read from stored settings |
| `apps/supabase/supabase/schema/110-admin-audit-log.sql` | `admin_audit_log`: project, actor, entity, actions |
| `apps/supabase/supabase/schema/507-admin-contestant-rpcs.sql` | `private.audit_record` and who it refuses |
| `apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql` | the masked identifier, `admin_identifier_reveal` |
| `apps/supabase/supabase/schema/304-terms-of-use-acceptances.sql` | the table's key and its two policies |
| `apps/supabase/supabase/schema/111-contestant-requests.sql` | `contestant_requests` |
| `apps/supabase/supabase/schema/509-admin-nomination-review-rpcs.sql` | `request_entity_name_change` |
| `apps/supabase/supabase/schema/100-tenancy.sql` | `accounts` and `projects` |
| `apps/supabase/supabase/schema/010-utility-functions.sql` | `get_localized` (a function with no project argument) |
| `apps/supabase/supabase/functions/identity-callback/index.ts` | the request, the sign-in branch, the entity-type rule, the account look-up, the find-or-create call, the provider environment |
| `apps/supabase/supabase/functions/identity-callback/requestContract.ts` | the required project of a request |
| `apps/supabase/supabase/functions/identity-callback/claimConfig.ts` | which claim is the match value |
| `apps/supabase/supabase/functions/identity-callback/signIn.ts` | the sign-in of an existing account |
| `apps/supabase/supabase/functions/identity-callback/appMetadata.ts` | what the account's metadata keeps and removes |
| `apps/supabase/supabase/functions/_shared/placeholderEmail.ts` | how the placeholder address is built |
| `apps/frontend/src/routes/api/oidc/authorize/+server.ts` | the settings check, the redirect address, the flow cookies |
| `apps/frontend/src/routes/api/oidc/callback/+server.ts` | the code exchange, the Edge Function call with the project, the arrival cookie |
| `apps/frontend/src/routes/contestant/register/+page.server.ts` | the registration page's load |
| `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts` | the settings read, the gates, the entity list |
| `apps/frontend/src/routes/contestant/(protected)/+page.server.ts` | what the root shows for none, one or several entities |
| `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts` | how an entity route names its entity |
| `apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts` | where the context reads the settings and the editing lock |
| `apps/frontend/src/lib/supabase/server.ts` | the session cookie's options |
| `apps/frontend/src/lib/supabase/browser.ts` | the browser client's options |
| `apps/frontend/src/lib/cookies/index.ts` | the flow cookies' options |
| `apps/frontend/src/lib/auth/roles.ts` | the entry gate's matching rule and the contestant grant shapes |
| `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts` | where an adapter's project comes from |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` | the project passed to the contestant reads, the terms read, the cross-project guard |
| `apps/frontend/src/hooks.server.ts` | the project published on each page |
| `packages/app-shared/src/settings/contestantAppSettings.ts` | the registration modes |

Read for orientation and not cited: `apps/supabase/supabase/functions/identity-callback/placeholderAccount.ts`, `apps/supabase/supabase/functions/identity-callback/registrationMatrix.ts`, `apps/frontend/src/lib/supabase/universal.ts`, `apps/frontend/src/routes/api/contestant/identity-provider/+server.ts`, `apps/frontend/src/lib/auth/homeApp.ts`.
