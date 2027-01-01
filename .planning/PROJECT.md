# OpenVAA Framework Evolution

## What This Is

OpenVAA is an open-source framework for building Voting Advice Applications (VAAs). It's a monorepo with a SvelteKit frontend, Supabase backend, and shared packages for matching algorithms, filters, and data management. The monorepo uses Turborepo for cached builds, Changesets for versioning, and publishes core packages to npm. This project covers framework evolution: modernizing infrastructure, building Claude development skills, upgrading the frontend stack, and stabilizing the Supabase backend.

## Core Value

A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

## Last Shipped (workstream `voter-compare`): v2.27.1 Voter Tools — Opinions, Browsers and Screen Readers

**Status:** ✅ SHIPPED 2027-01-01. 1 phase (345), 1 plan. **7/7 requirements satisfied.** Merged into `akita-ship-wip` (PR #1045), not deployed. Milestone-close gate: full E2E `tests/e2e-runs/v2271-full` **1503/1503** at `fed410f8b`, the merged head of the PR (exit 0, not void), and the visual project 8/8; audit `tech_debt`, no gaps. Archives: `.planning/milestones/v2.27.1-ROADMAP.md`, `v2.27.1-REQUIREMENTS.md`, `v2.27.1-MILESTONE-AUDIT.md`, `v2.27.1-phases/`.

**Delivered:** A voter searches and orders the questions of an entity's opinions, and the voter tools work in Safari's engine, Firefox and with VoiceOver.

**Owed:** a real phone, NVDA and JAWS; a native reading of v2.27's new texts.

## Shipped before (workstream `voter-compare`): v2.27 Voter App — Answering and Comparison

**Status:** ✅ SHIPPED 2026-12-31. 10 phases (330-339), 12 plans. **29/29 requirements satisfied.** Merged into `akita-ship-wip` (PR #1041), not deployed. Milestone-close gate: full E2E `tests/e2e-runs/v339-merged-full` **1499/1499** at `d19f3ddf8`; audit `tech_debt`, no gaps. Archives: `.planning/milestones/v2.27-ROADMAP.md`, `v2.27-REQUIREMENTS.md`, `v2.27-MILESTONE-AUDIT.md`, `v2.27-phases/`.

**Delivered:** A voter who has reached the results changes and adds answers anywhere they are shown, sees the effect at once, bookmarks the parties and candidates that interest them, and compares those question by question. On a wide screen what opens stands beside the page.

**Owed:** the operator's word on the choices taken without asking, and a native reading of the new texts.

## Current Milestone (workstream `project-setup`): v2.25 Guided Project Creation

**Goal:** an administrator with an empty project answers a few questions, gets the project set up from the answers, fills a workbook made for exactly that project, and can have an agent do the filling.

**Status:** started 2026-12-26. Phases 300-303, 18 requirements. Based on v2.24. Only Phase 300, the wizard, is approved. See `.planning/workstreams/project-setup/ROADMAP.md`.

## Current Milestone (workstream `admin-content`): v2.24 Admin App — Complete

**Goal:** an administrator sets up and runs a whole election project in the Admin App: editors, import and export for every collection, app and project settings, translation overrides, predefined nominations and invitations, contestant account tools, mass mail, and matching against the official nomination list.

**Status:** started 2026-12-23. Phases 280-292, 56 requirements. Based on v2.23. See `.planning/workstreams/admin-content/ROADMAP.md`.

## Last Shipped (workstream `admin-content`): v2.21 Admin App — Component Harmonisation & Question Editing

**Status:** ✅ SHIPPED 2026-12-18. 9 phases (240-248), 90 plans (10 of them UAT gap closure). **36/36 requirements satisfied.** Milestone-close gate: full E2E `tests/e2e-runs/248-gaps-full-4` **1169/1169** at `3d47ac6e3` and the operator's `248-tooltip-full-2` 1169/1169 at `9ea36761f`; operator UAT re-check of the editor and the import preview passed 2026-12-18; audit `tech_debt`, no gaps. Archives: `.planning/milestones/v2.21-ROADMAP.md`, `v2.21-REQUIREMENTS.md`, `v2.21-MILESTONE-AUDIT.md`, `v2.21-phases/`. Branch `feat/admin-content-editing` (draft PR #959), on `akita-ship-wip` `77965c408`; not merged, no tag.

**Delivered:** An admin edits a project's questions and categories in the Admin App (list with filters and answer counts, create, edit every question type in every locale, reorder by keyboard and drag, publish with readiness refusals, delete with stated consequences) and moves them in and out as JSON, CSV or XLSX keyed by external ids, through a browser-built preview and one all-or-nothing commit. Questions and categories carry a `draft` flag that hides them from voters, candidates and organization editors on every read path. The Admin App's pages share one accessible kit (no external library), scanned by axe in light and dark.

**Owed:** native translation review of the new Admin strings (deferred by the operator); the kit under v2.20 branding (UAT 6, after v2.20 merges); 246 review WR-06. At merge, the operator decides the order against v2.23 (PR #960), keeps v2.20's Branding NavItem in `AdminNav.svelte`, decides which `Layout.svelte` wins at the v2.20 merge, and sequences multi-tenant-foundations (v2.21 is squashed into its base. The open collision is with v2.20: its `00033_public_branding`, `00034_account_mail_branding` and `00035_public_posters` share numbers with the base's `00033`–`00035`, and both lines re-issue `get_public_app_settings` and `account_access_mail_settings` and change pgTAP 38 and 63; whichever lands second renumbers and merges).

## Last Shipped (workstream `test-speed-debt`): v2.22.2 Operator Rulings Follow-ups

**Status:** ✅ SHIPPED 2026-12-15. 1 phase (256), 5 plans. **6/6 success criteria satisfied** (no REQUIREMENTS.md). Milestone-close gate: full E2E `tests/e2e-runs/256-final` **1034/1034** at `cf5ea00d1`, test identities equal to `255-final`'s; audit `passed`. Archives: `.planning/milestones/v2.22.2-ROADMAP.md`, `v2.22.2-MILESTONE-AUDIT.md`, `v2.22.2-phases/`.

**Delivered:** The operator's rulings of 2026-12-15. The inlang plugins are vendored as two hash-pinned bundles with a provenance record and a guard, so the build no longer needs jsDelivr. `getLinkText` uses a two-part-suffix heuristic without `tldts`, and `InfoAnswer`'s link list is server-rendered again, with the client bundle 111 kB gzip smaller. The demo election's names take the year of `SEED_ELECTION_DATE`. An embedding spike measured the Voter App in a cross-site iframe in Chromium and recommends an iframe on voter routes with a `frame-ancestors` allowlist.

**Owed:** The embedding decision and the Firefox and Safari measurements are the operator's. Phase 251's CI-only proofs are carried from v2.22.

## Previous (workstream `test-speed-debt`): v2.22.1 Milestone Code Debt and Planning-Reference Sweep

**Status:** ✅ SHIPPED 2026-12-15. 2 phases (254-255), 23 plans. **8/8 success criteria satisfied** (no REQUIREMENTS.md; phase 255's SC1 by its completeness standard). Milestone-close gate: full E2E `tests/e2e-runs/255-final` **1034/1034** at `e7033ba1a`, test identities equal to `254-final`'s; audit `passed`. Archives: `.planning/milestones/v2.22.1-ROADMAP.md`, `v2.22.1-MILESTONE-AUDIT.md`, `v2.22.1-phases/`.

**Delivered:** The full run's slowdown ruled the host's with A-B-A evidence; 11 + 2 todos closed; WR-02 (the handle awaits the session, so a late refresh lands on the response); a Paraglide empty-catalogue guard on the compile and the build; dev-seed dates from `SEED_REF_DATE` and declared external-id prefixes; `getLinkText` via `tldts` with Unicode IDNs; a pre-commit ESLint wrapper that follows the workspaces' lint scopes; 122 files' comments swept of planning references, with a rewrite ledger and a restack recipe for the parallel branches; rule 3 as the report-only `yarn report:planning-refs`.

**Owed:** Phase 251's CI-only proofs, carried from v2.22. Rule 3 becomes enforcing once v2.20, v2.21 and multi-tenant have restacked onto the sweep.

## Previous (workstream `test-speed-debt`): v2.22 Faster Tests, CI Tooling and Low-Attention Debt

**Status:** ✅ SHIPPED 2026-12-14. 4 phases (250-253), 26 plans. **21/21 success criteria satisfied** (no REQUIREMENTS.md; Phase 251's SC6 by override). Milestone-close gate: full E2E `tests/e2e-runs/253-final` **1034/1034** at `bf51269ff`; audit `passed`. Archives: `.planning/milestones/v2.22-ROADMAP.md`, `v2.22-MILESTONE-AUDIT.md`, `v2.22-phases/`.

**Delivered:** A measured, faster E2E schedule (53.5 → 50.9 min on the same base) and a frontend unit suite split into node and jsdom projects (−12.6 %); CI on one shared install with fewer Supabase-hosting jobs, plus dedupe, link-check, lint-reach and spec-typecheck gates; ten low-attention bugs fixed, among them the cold `/results` server crash and the confirm page's early press; small tech debt and test hardening; 39 todos closed in all.

**Owed:** Phase 251's CI-only proofs (Yarn cache hits, the consolidated `sql-lint`, `e2e-visual` inside 15 min, the new lint-job steps on a pull request). The two closing runs took about 61 min against 49.0 for `252-final-2`, attributed to the host and not diagnosed.

## Last Shipped (workstream `preference-order`): v2.19 Preference-Order Question Type

**Status:** ✅ SHIPPED 2026-12-11. 6 phases (211-216), 17 plans. **24/25 requirements satisfied; INPUT-05 partial by operator ruling (2026-12-11).** Milestone-close gate: full E2E `tests/e2e-runs/v2.19-debt-full` **1027/1027** at `36e24477b`; audit `tech_debt` with every item resolved but the deferred walk; Nyquist validation compliant for all six phases. Archives: `.planning/milestones/v2.19-ROADMAP.md`, `v2.19-REQUIREMENTS.md`, `v2.19-MILESTONE-AUDIT.md`, `v2.19-phases/`.

**Delivered:** A question can ask for a ranking of its choices (`QUESTION_TYPE.PreferenceOrder`, GitHub issue #98). Candidates answer it in the Contestant App, voters answer it in the question flow, it counts in matching when it is an opinion question (pairwise subdimensions: normalised Kendall tau for complete rankings, penalty-½ for partial ones, no change to the matching package's distance, space or weights), parties without their own ranking are matched on a Borda count of their candidates', and voters see a candidate's ranking and its comparison with their own on the entity's page. One accessible `RankingInput`, on an `OrderedSelection` class shared with the ordered multiple-choice input, serves both apps; the database validates ranking questions and answers; the demo template and the base E2E dataset carry ranking questions.

**Known deferred item:** INPUT-05's VoiceOver (macOS, iOS) and touch walk is deferred to the pending todo `.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`, which automates it; its axe and seven-locale halves are met. INPUT-05 stays unchecked.

## Current Milestone (workstream `voter-production`): v2.20 Voter App — Readiness for Production Release

**Goal:** Any OpenVAA deployment can brand itself per project and ship a production-quality Voter App, including the field-proven voter features of the Luxembourg and DUF deployments, reimplemented on the current stack.

**Branch and base:** `feat/voter-production-readiness`, cut from the v2.19 review stack's tip (`ship/preference-order-8-planning`, `46183e4b2`). That stack is still in review and may be restacked, so this workstream expects rebases onto a moving base. Phases continue from 216 → start at 217.

**Target features:**
- Front pages and top bar: the Voter, Contestant and Admin Apps' front pages and the shared top bar, folding in the Header/Banner review follow-ups (header style settings; a static banner with layout-supplied header content)
- Per-project branding stored in the database, generic to any deployment: colours (with derived shades), fonts, logo and images, the front page and the voter content pages (about, info, privacy)
- Video player: an audit first, then aspect ratios that follow the video, a looping "waiting" video before the user presses play, and app-rendered captions in place of the browser's own
- Quick results while answering: the voter sees the live top matches during the question flow (from `deploy-luxemburg-vaa-2025`)
- Voter-set question weights that count in matching (from `deploy-luxemburg-vaa-2025`)
- Other generally useful features of the Luxembourg and DUF deployments (`deploy-luxemburg-vaa-2025`, `deploy-duf-vaa-2025`, `deploy-duf-vaa-2026`, `feat-improvements-from-duf-vaa-2026`), inventoried and classified port / config / skip, then scoped by the operator; those branches are on the v0.1 base, so features are reimplemented, not cherry-picked

**Constraints:** WCAG 2.1 AA throughout, brand colour contrast and captions above all; every user-facing string localised.

**State (2026-12-24):** all 13 phases are complete; not merged and not marked shipped (draft PR #961 onto `akita-ship-wip`). Delivered: per-project branding with an Admin editor and branded account mail, a settings-driven top bar, front and content pages, the reworked video player with app-rendered captions, question weights, live top results, the small ports, and the analytics and research hooks. Proof on the final code: full E2E run 1346 of 1346, and all 12 CI jobs green.

**Owed:**
- The da, et, fr and lb texts are machine-written and ship without a native speaker's review (operator's decision).
- Not checked by hand in the device walk: phase 229's `229-WALK.md`, section 8. Android with TalkBack and screen readers on Windows were not covered.
- The accessibility scans judge button and select labels, but leave 595 other texts undecided, none a measured failure; the operator decides whether any should fail (`229-12-CONTRAST.md`). Hovered, pressed and focused buttons are judged only where a scan sets that state.
- The question import checks neither video content nor the locales of range labels (pending todo `2026-12-23-question-import-video-and-range-label-locales`).
- After deployment: the share menu on an iPhone, videos and captions from the hosted storage, link previews in social networks.
- The localized publisher logo is not here; it exists on PR #920.
- Migration numbers, settled with v2.23: v2.20 holds 00038 to 00041, v2.23 holds 00042 to 00052.
- Pending todos found at the close, both also on the base branch: the admin login on an open project without elections, and the contestant profile lost when its background refresh fails.
- Any product or test change before the merge reopens CLOSE-01: it owes a new full run and a new evidence branch.

## Last Shipped (workstream `multi-tenant`): v2.23 Multi-Tenant Foundations

**Status:** ✅ SHIPPED 2026-12-23 with Known Gaps. 17 phases (260-275, 270.1 inserted), 131 plans, 54/59 requirements; audit `tech_debt`. Archives: `.planning/milestones/v2.23-ROADMAP.md`, `v2.23-REQUIREMENTS.md`, `v2.23-MILESTONE-AUDIT.md`, `v2.23-phases/`. Branch `feat/multi-tenant-foundations` (PR #960); not merged, no tag.

STATIC-04/05 closed on 2026-12-24: a project's stored theme, font and logo override the static defaults per request, proven by `two-project-isolation`. **Owed:** the hosted applies of INFRA-01 to 03, the hosted checks and a native review of the support texts (`.planning/MILESTONES.md`, v2.23 § Known Gaps).

**Goal:** This repository can run one deployment that serves many projects at once on `*.<tenant zone>` subdomains. The project is resolved per request; settings and locales are per project; the authority and lifecycle RPCs exist; the infrastructure covers wildcard subdomains and auth callbacks; and documented seams let the private `OpenVAA/vaa-saas` repository build every multi-project UI downstream.

**Branch and base:** `feat/multi-tenant-foundations`, cut from `feat/admin-content-editing` (`ee1234fa1`) with the audit commits. It follows v2.21 (phases 240–248) and runs beside v2.20 (217–229). Phases 260 and up are reserved for this workstream.

**Target features:**
- Two project-resolution modes: `single` (the default; unchanged behaviour) and `host` (project from the request host through `project_domains`)
- Edge Functions, mailed links and the mail sender per project
- Data model: `project_domains`, a create-project RPC, a project lifecycle, the bootstrap split, per-project locale subsets
- Authority RPCs (database and adapter only): projects I reach, a project's people, revoke, a cross-project pending-task page, wider auditing
- Per-project configuration (a CONFIG-01 audit, then the move, consent modes included) and StaticSettings pruned to five keys
- Analytics events stamped with project and host
- Terraform for a wildcard tenant zone, host forwarding, a wildcard auth redirect entry and one central bank-ID callback
- Upstream/downstream contract and seams, proven by an in-repo downstream fixture
- An audit of global contestant users across projects (IDP-01), with no implementation

**Constraints:** no multi-project UI ships upstream; single-project deployments upgrade with no changes; XC-4, SRV-1 and XC-56 (`akita-ship-wip`) are prerequisites, not redone here. `deploy-nuortenvaalikone` is not a model for this milestone; it may pin its upstream at v2.21.

**Sources:** `.planning/research/multi-tenant/AUDIT.md`; requirements and roadmap in `.planning/milestones/v2.23-REQUIREMENTS.md` and `v2.23-ROADMAP.md`.

## Current Milestone (workstream `contestant-production`): v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027

**Goal:** The Contestant App is ready for its first real deployment — Nuorten vaalikone 2027 (`OpenVAA/deploy-nuortenvaalikone`, `https://nuortenvaalikone.openvaa.org`) — where candidates of the 2027 parliamentary election register themselves with bank ID, define their own nomination, and fill in their profile and answers in Finnish, Swedish or English.

**Deployment shape (operator, 2026-11-28):**
- Contestants are **candidates only**; parties exist as data the candidates pick as their parent.
- Candidates **self-register with Idura bank ID** (the identity-provider integration itself is handled separately) and **edit their own nominations**; candidates are not bulk-imported, and bulk import is not combined with bank authentication.
- Locales **fi, sv, en**, Finnish as the project default.
- Operators load elections, constituencies, parties and questions by bulk import; quick Admin App tools for candidate and nomination management come in the milestone's late phases.

**Target features:**
- Correctness: the bugs candidates and voters will hit (contestant locale persisted for mail, stale entity after an administrator's change, the ordered-choice `Input` crash, 320 px overflow, drawer Escape, link-list answers, missing translation params)
- Nomination editor integrity: a save does not destroy changes an administrator made meanwhile; the write path is bounded; the editor states no test has seen are exercised
- Scale and operations: thousands of candidates and a sign-in rush (sequential scans, a second `getUser` round trip, portrait caching), client error reporting, instance-branded account mails, and the blocking intermittent E2E failure fixed
- Locales: Finnish served unprefixed as the default, one source for the project's default locale, fi/sv native-speaker review, entry-flow strings at 320 px
- Accessibility sign-off (WCAG 2.1 AA) of the candidate flows before real users
- Candidate UX polish (info questions by category, textarea autosave, bulk opinion editing, ordered-select reordering)
- Late phases: quick Admin App tools for candidates and nominations, including the parent-party confirmation queue

**Prerequisites outside this workstream:** v2.17 Phase 189.1.2 (publishable and secret keys) completed in the `deployment` workstream; v2.16 Phases 178 and 179 are executed and verified but not yet ticked or archived (v2.16 stays open in the root record).

## Current Milestone: v2.16 Contestant App — Registration Modes & Multi-Entity Editing

**Goal:** A candidate or an organization (party) user can register by any mode the project allows, land in one Contestant app that serves both entity types, and — when they hold grants on several entities — choose which one to edit.

**Source of the definitions:** `CAND-APP-PLAN.md` at the repo root (operator, 2026-10-04) is the authoritative flow and nomenclature; `162-USER-RIGHTS.md` and `162-IMPLEMENTATION-BRIEF.md` §§ 6.1–6.2 are the model it implements. Where they disagree, `CAND-APP-PLAN.md` wins.

**Target features:**

- **Nomenclature — the Contestant app.** Internally the candidate app becomes the Contestant app: every `candidateApp`-type symbol (identifiers, message namespaces, contexts, route constants) is converted to `contestantApp` at the earliest moment, before feature work builds on the old names. The routes move from `candidate/` to `contestant/` with them. In the UI the app is named by a setting-dependent term: "Candidate and party app", "Candidate app" or "Party app".
- **Two project settings.** `contestantApp.entityTypes` (the operator's `contestant_app_entities`: `candidate` | `organization`, a list) says which entity types the app serves; a registration-mode × entity-type matrix over `identity_provider`, `email` and `code` says how a user of each served type may register (any cell may be empty), stored as `contestantApp.registrationModes`. Settled 2026-10-05 (171-A1, 171-A3 (b)): both are JSON inside `app_settings.settings`, within the existing `contestantApp` root, deduplicated at parse.
- **Invitations that define grants in advance.** An admin seeds an entity with immutable data plus an email or a registration code; the invitation carries the grant the user receives on claiming it, prevents duplicates, and keeps a used code so that re-entering it asks for the password instead. The mechanism is settled (2026-10-05, 174-A1, 174-A3 (c)): a `public.invitations` table claimed through one `SECURITY DEFINER` function after a GoTrue emailed-link sign-in, promising a general grant spec `(scope, target_type, target_id, role)` or a child table of grants per invitation.
- **`terms_of_use_accepted` moves from the entity to the user.** It stops filtering which candidates are public — every RLS, storage and RPC conjunct on it is removed. A backlog item records the Admin-app counterpart: an entity whose primary editor has not accepted the ToU cannot be confirmed, or confirms with a warning.
- **Three registration modes, one flow.** Screens A–G of `CAND-APP-PLAN.md`: login with a Register entry (A, B), a registration-mode selector (C), the identity-provider round trip with success and error screens (CI, CI1, CI2), email entry after a code (D1), code reuse asking for the password (D2), the "email sent" screen with rate-limited resend and no backend error surfaced (E), then layout-level gates for setting a password (F) and accepting the ToU (G). With the identity provider, the user and the entity are created together when the provider's flow completes (settled 2026-10-04; 179-A3), and no email confirmation is needed to start editing: the address entered on CI1 is recorded as pending until its confirmation link is opened (179-B1). The user chooses the entity type in the mode selector (C), before the provider's flow, when more than one is allowed (REG-06); on CI1 an organization enters its name and abbreviation through multilingual inputs. The set-password gate applies only to a user who arrived through an emailed sign-in link; terms-of-use acceptance is recorded per user and project.
- **Entity selection (H).** A user holding grants on several entities picks which to edit from a list of simple `EntityCard`s, and can switch; a single-grant user skips the screen.
- **Contestant home and nominations (I, J, K).** Home lists every task for the selected entity, the first being "Define nomination", incomplete while the entity has none — an entity without a nomination no longer throws. Nominations get their own view (moved out of the profile) and an editor: election and constituency selection as in the voter app — filtered to the elections whose type admits the entity's type, and skipped when there is one election with one constituency (177-C2 (b)) — then one card per election–constituency pair with an election-symbol input and a party/alliance parent selector (with "Other" as free text, stored in `customData.requestedParentOrganization`; required for candidates in `organization_list` elections; the new default election type `organization_list_and_independents` also allows a candidate with no party — 177-A3 (b), 177-A4 (b)). Profile, questions and preview (L…) are available only once a nomination exists.
- **Centralised task state.** One derived state in the contestant context holds the incomplete tasks and the "next step"; every Continue button is wired to it.
- **Both entity types throughout.** Profile, questions, preview and settings work for organizations as well as candidates — today the data writer hard-codes `ENTITY_TYPE.Candidate` and throws on any other type.
- **Fold-ins.** The forgot-password PKCE code exchange; bank-identification failure messages (CI2, seven locales); E2E coverage of the email and invite paths that follows the real verify redirect; shared, extracted registration components; and correctly typed inputs that accept autofill and password-manager behaviour.

**Key context:**

- **Deferred:** `open` sign-up and `parent_email` (an organization inviting its own candidates).
- **Known constraints to lift:** `get_candidate_user_data` assumes one entity per user per project — it raises `ERR_ENTITY_IDENTITY_AMBIGUOUS` — and so does the frontend's candidate-only sign-in gate. `idx_grants_one_candidate_editor` does not: it limits a candidate to one editor, not a user to one candidate, and it is kept (record corrected 2026-10-05, 173-A1); `invite-candidate` redirects to `/candidate/complete-registration`, which does not exist; `identity-callback` creates the user and candidate in one step and discards the typed email and the chosen nominations.
- **Nothing is deployed** — no backwards compatibility is owed for the schema, the settings shape or the renamed symbols.
- **Cardinal rule in force:** no failing E2E test, no exemptions. The rename and each flow change close on a full-suite green run.
- **Research:** skipped at milestone level; requirements are iterated with the operator.
- **v2.15 close is pending in a separate session.** This milestone was started on `feat/entity-signup-multi-grant` (off `fix/888-review-findings`) before v2.15 was formally completed; the v2.15 section below, the v2.15 phase directories and `MILESTONES.md` are left for that run, and this branch is rebased onto it afterwards.
- Phase numbering continues from v2.15 (last phase 169) → starts at **Phase 170** (no reset).

## Current Milestone: v2.15 Trustworthy Foundations — Guards, Seed Data & CI Coverage

**Goal:** Make every automated check in the repo one that can be developed against — closing the coverage holes, blind assertions, untrustworthy test data, and missing CI gates that v2.14 surfaced but did not close.

**Target features:**

- **Visual gate — sensitivity + independence.** `maxDiffPixelRatio: 0.01` is a proportional budget over unbounded-height `fullPage` screenshots, so the gate blinds itself as pages grow (measured at v2.14 close: `voter-results-desktop` 1280×3684 PASSED an injected regression at 19,484 px / 0.41%, that `voter-results-mobile` FAILED at 1.21% — near-identical absolute damage, opposite verdicts). Absolute-cap (`maxDiffPixels`) vs bounded-capture (element-scoped/clipped) is **deliberately deferred to phase research**, decided against measured run-to-run noise floors. Paired with self-hosting Inter to remove `fonts.googleapis.com` egress from the now-blocking `e2e-visual` job — both need the same container re-baseline, so doing them together costs one.
- **Unit-test coverage holes — close the class, not the instance.** `core`, `matching`, `llm`, `question-info`, `argument-condensation` declare no `test:unit`; 18 test files run under no CI command. Wire `matching` + `core` first (core product logic — distance metrics, position mapping); make an explicit fix-or-documented-skip decision for the three Experimental packages (they may legitimately need API keys). Then the **invariant guard**: a `packages/*` workspace containing test files but declaring no `test:unit` fails by name, so the hole cannot reopen with the next package.
- **Candidate-app scan coverage.** `assertNoRawI18nKeys` rides on `assertAxeScan`, which reaches only 7 voter routes × 2 themes — the candidate app has never been axe-scanned and two named F2 sites stay blind (`candidate-journey.spec.ts:924`, `candidateProfilePage.fixture.ts:179` — citations corrected 2026-08-27 by `147-05` from `147-SCOUT-INVENTORY.md` § D; both line numbers had drifted, and **both sites are still blind at Phase 147's close, by design** — the phase closed the class on the candidate surfaces by extending the scan family, and deliberately did not patch either matcher). Extend the route family to authenticated `(protected)` candidate routes; the raw-key gate comes along for free. Requires an authenticated scan fixture and a dataset decision; **a11y fallout on never-measured surfaces is owned in-milestone** (Phase 135 GUARD-02 precedent).
- **E2E integrity.** Diagnose and **close** DEF-135-04 — the 1-in-8 intermittent `EPERM-07` term-trigger failure held open at v2.14 close under an explicit written waiver against CLAUDE.md's cardinal rule (`.planning/v2.14-CARDINAL-RULE-WAIVER.md`); the waiver was to be discharged, not renewed. **DONE — Phase 138, 2026-08-14:** discharged unrenewed on a named root cause (a URL-committed-before-DOM-swapped ordering defect that the walk's navigation settle released into), a negative-control pair and 16 consecutive full-suite runs; no successor waiver. The unlocalised multi-second excursion remains a live open item. Plus: replace the process-identity preflight with a **served-app assertion** — a foreign Vite dev server from an unrelated project took `:5173`, passed the "listener is a node process" check, and two full runs silently scanned someone else's app. Any check that inspects the process rather than the response is defeatable; the response is the thing under test.
- **Assertion quality — the fake-guard sweep remainder.** Ten open findings from `.planning/audits/2026-08-11-fake-guard-sweep.md` that Phase 136 did not remediate: F3 (27 `*.teardown.ts` files asserting `toBeGreaterThanOrEqual(0)` — unfailable by construction), F9 (absence-only assertions with no positive control), F13 (`TemplateSchema` not `.strict()`), F15–F20. Plus widening the `svelte/store` ESLint guard from `lib/contexts/**` + `routes/**` to the whole `apps/frontend/src/**` tree.
- **Seed-data trustworthiness.** Per-collection strict template row types + a runtime unknown-prop guard that throws naming the row's `external_id` and the offending key — loose `Record<string, unknown>` rows silently accept misspelled sentinels (`_elections` on a `questions` row was dropped on the floor with no type error and no warning). Subsumes F13. Plus fixing `default.ts`, the developer-facing first-run dataset: `yarn db:reset-with-data` currently yields 0 parties and no candidates tab.
- **CI + type-system gates.** Wire `db:lint:sql` into GitHub Actions (the script exists in `package.json`; no job invokes it) and integrate SQL formatting into `lint`/`format`. Add secrets + vulnerability scanning. Audit `RETURNS TABLE` RPC nullability: Postgres stores no nullability metadata for those output columns, so `supabase gen types` emits every one as non-null — `parent_nomination_id` is NULL on every root nomination but typed `string`, which makes TypeScript flag real null-guards as dead code.

**Key context:**

- **Discipline carried from v2.14, non-negotiable:** prove the guard fails before claiming it guards. Every new or repaired assertion is run as a negative control **twice** — once against the old assertion to prove blindness, once against the new one to prove the fix. An assertion that cannot fail is worse than no assertion.
- **Re-baseline constraint:** visual baselines are captured in `mcr.microsoft.com/playwright:v1.58.2-noble`, `--platform linux/amd64`, dev server bound `--host 0.0.0.0` (not loopback, per D-136-06-2). **Never on a developer Mac** — that mismatch is what left the visual-regression project non-functional between v1.2 and Phase 136.
- **Single-source caveat:** F15, F16, F18, F19 and the F20 table come from a delegated sweep and are reported at that subagent's confidence, not independently verified. Any phase picking them up must re-read the cited lines before planning around them — one of them may not survive contact.
- **Cardinal rule in force:** no failing E2E test, no exemptions. This milestone discharges the one standing waiver rather than carrying it forward.
- Grounded in v2.14's own close-out findings and a backlog scan — internal scaffolding/coverage work over existing features, not new product surface.
- Phase numbering continues from v2.14 (last phase 136) → starts at **Phase 137** (no reset).

## Last Shipped: v2.14 E2E Coverage Expansion + Svelte 5 Idiom Polish + svelte-check Zero

**Status:** ✅ SHIPPED 2026-08-12. 19 phases (118-136), 101 plans. **58/58 requirements satisfied.** Milestone-close gate: full E2E **134 passed / 0 failed / 0 did-not-run** (fresh dev server + clean DB) · `yarn test:unit` exit 0 (21/21 tasks) · visual regression 7/7 in-container, four consecutive clean runs, **proven to discriminate** · svelte-check 0/0 · format + lint clean. Closeout type `override_closeout` — Phases 134/136 verified `human_needed` (D-18 native-speaker review, operator-accepted; REAL-03's first CI run, not executable locally), and DEF-135-04 closed under an explicit written waiver (`.planning/v2.14-CARDINAL-RULE-WAIVER.md`). Full record: `.planning/MILESTONES.md` + `.planning/milestones/v2.14-ROADMAP.md`. **No active milestone — next is `/gsd-new-milestone`.**

**Original goal:** Drive the Voter & Candidate E2E suites to comprehensive feature × settings coverage (Admin App excluded from feature/E2E scope), complete the Svelte 5 runes idiom polish, and clear `apps/frontend` svelte-check from 151 → 0 — holding the 3× determinism standard throughout. Phase numbering continues from v2.13 (last phase 117) → starts at **Phase 118** (no reset).

**Target features:**

- **E2E — settings-permutation matrix** — question-flow path combos (`questionsIntro × categoryIntros × allowSkip`), election/constituency sequencing (`disallowSelection`, `startFromConstituencyGroup`), results display (`sections × cardContents × hideIfMissingAnswers`), `entityDetails.contents` per entity type, candidate question media (`hideVideo`/`hideHero`), `interactiveInfo`, missing-data markers, `minimumAnswers`, maintenance mode, `organizationMatching` disclosure.
- **E2E — flows** — filters (fixture exists, never exercised), alliance rendering, voter-answer-vs-entity comparison (4 cases), per-category match breakdown, skip/delete/back navigation, mid-session locale switching, dark mode, user-preferences + tracking-consent round-trip, navigation menus (both apps), full bank-auth round-trip, mobile interactive.
- **E2E — question-type variants** — multi-choice categorical, number, and text/multi-text opinion questions.
- **Coverage-unblocking product work** — build the MultipleTextQuestion input + the multi-choice categorical opinion variant; fix the broken default seed template; fix the `/nominations` route to fetch questions.
- **E2E reliability hardening** — triage the ~6 deferred "v2.11+ hardening" flake/race todos (drop stale, fix real); keep the suite deterministically green to the 3× standard.
- **Svelte 5 idiom polish** — `onMount`/`onDestroy`→`$effect` + reactive `let`→`$state` (~24 files); extend the `svelte/store` ESLint guard app-wide; post-runes visual verification pass; 2 context bugs (`candidateContext.questionBlocks` missing `entityType`; `userData.save()` skipping `null` `termsOfUseAccepted`).
- **svelte-check → 0** — 151 → 0 incl. admin: `supabaseDataProvider.ts` (79 errors, 52%), the adapter+context typing layer, `qs` ambient types, admin-jobs `+server.ts` `cookies` cluster, delete `_spikes-017-019` scaffolding, docs a11y warning.

**Key context:**

- Grounded by a 4-agent feature/coverage/type-health/backlog audit (2026-06-13/14), not external domain research — this is an internal hygiene + test-coverage milestone over existing features.
- **Admin App excluded** from feature/E2E coverage scope, but **INCLUDED** in the svelte-check → 0 cleanup (the ~14 admin-related type errors get cleared to hit literal zero).
- **Voter-side open-comment (`customData.allowOpen`) + voter-side required-info enforcement are explicitly OUT** — not applicable to the voter app; removed from scope entirely (reverses the v2.9 SETTINGS-02/03 PRODUCT-GAP routing).
- Hard Svelte-4 syntax is already 100% gone (v2.11–v2.13: zero `export let`/`$:`/`svelte/store`/`createEventDispatcher`/slots/`on:` in `apps/frontend/src`). "Svelte 5 cleanup" here means **full idiom polish**, not Svelte-4 removal.
- Frontend-only scope (`apps/frontend/src/**` + `tests/**` + `apps/docs` 1 warning); packages already green. svelte-check (not `tsc`) is the frontend type gate; the documented baseline is **151**.

## Last Shipped: v2.13 Context-as-Class Migration

**Status:** ✅ SHIPPED 2026-06-13. 12 phases (106-117), 34 plans. **15/15 v1 requirements satisfied** (CLASS-01..07, FLATTEN-01/02, RENAME-01/02, SWEEP-01/02/03, GATE-01). Milestone-close green gate PASSED — full E2E **95/95 to the 3× determinism standard** (fresh server, clean DB) + unit (frontend 766 + dev-seed 450) + typecheck (0 net-new over the 151 baseline) + lint all green. Every remaining Svelte 5 reactive context is now an idiomatic class (8/9 top-level; `layoutContext` orchestrator deferral documented); the `reactiveFoo`/`Foo` duplicate handles + the Phase-102 `_poc*` scaffolding are gone; the absorbed-from-v2.12 Store→State rename + last `svelte/store` straggler clearance + app-wide ESLint guard all landed. **Phase 117 (added mid-milestone)** root-caused + fixed a real `$derived(ctx.dataRoot)` cold-entry reactivity bug the gate surfaced (Svelte 5 referential-equality downstream-skip over an identity-stable `#version`-bridge accessor — 12-site direct-read codemod + CLAUDE.md carve-out + new `cold-entry-dataroot` E2E project). Phase numbering continued from v2.12 (superseded) at **Phase 106** (no reset). Full record: `.planning/MILESTONES.md` + `.planning/milestones/v2.13-ROADMAP.md`. **No active milestone — next is `/gsd-new-milestone`.**

**Goal (as delivered):** Convert OpenVAA's remaining Svelte 5 reactive contexts from the factory + `{ readonly current }` handle shape into idiomatic Svelte 5 **classes**, completing the runes transition — then finish the v2.12 leftovers folded in at the end (Store→State rename, last straggler clearance, milestone-close green gate).

**Target features:**

- **Tier-by-tier context-as-class conversion** — convert all remaining contexts (audit Groups A/B/C/D/E/G) to classes with `$state`/`$derived` fields + arrow-function methods, building on the 3 landed proofs (`dataContext`, `filterContext`, `darkMode`). Collapse the `{ current, instance }` split (spike 017), drop producer `untrack` workarounds, apply CONVENTIONS §17–22.
- **Drop `reactiveFoo`/`Foo` duplicates** — collapse each duplicate handle pair (e.g. `reactiveDataRoot` + `dataRoot`) into a single reactive class field; consumers read `dataRoot`, not `reactiveDataRoot`.
- **appContext spread-of-context fix** — replace the `{ ...dataCtx }` instance-spread (silently drops prototype getters / `$state` accessors on a class instance) with explicit getter forwarding.
- **Consumer read-API flatten + codemod** — flatten `.current` reads → bare class-field reads across consumers (the deferred Phase-103 codemod, re-shaped for classes); idempotent, destructure-trap contract preserved, green at every commit boundary.
- **Remove Phase-102 PoC scaffolding** — drop the `_pocDarkMode`/`_pocAppType`/`_pocGetRoute` additive surfaces on appContext + the `_poc*` PoC test objects.
- **"Store" → "State" rename** *(absorbed v2.12 P104)* — rename the rune-native stores (`answerStore`→`answerState`, plus `filterStore` / `popupStore` / `matchStore` / `candidateUserDataStore` / `questionBlockStore` / `nominationAndQuestionStore` / `question*` / `paramStore` / `editedAnswersStore` / `pageDatumStore`) + their files, types, and tests. The server-side `jobStore` and the `cookieStore` test mock are left untouched.
- **Straggler clearance** *(absorbed v2.12 P105)* — convert the last real `svelte/store` (`videoPreferences` in `lib/components/video/component-stores.ts`) to a rune, remove the stray `$: console.info` debug line in `TermsOfUseForm.svelte`, extend the `svelte/store` ESLint guard to the whole `apps/frontend/src/**` tree.
- **Green gate** — full E2E suite (incl. a11y-smoke) + unit + typecheck/lint; frontend-only scope.

**Key context:**

- Backed by spikes 017–023 + `CONTEXT-MEMBER-AUDIT.md` + `CONTEXT-CLASS-PROOF.md` + CONVENTIONS §17–22; decision **LOCKED 2026-06-12**. 3 production contexts already converted & green (drop-in, zero consumer churn) — a proven migration template.
- DataRoot/Filters stay **classes, not `svelte/store`** (stores considered + rejected: `.svelte.ts` consumers would need a `fromStore` re-bridge + a redundant second observable, and `set(sameRef)` reinvites the Phase-64 `safe_not_equal` over-fire).
- **Supersedes v2.12's Phase 102/103 handle-idiom approach** (get/set accessor + plain getter) — that codemod is abandoned; the class `$state` field *is* the idiom now. v2.12 archived as superseded.
- New hazard (spike 022): a class private `#version` loop self-perpetuates **without** tripping Svelte's synchronous `effect_update_depth_exceeded` guard (017 threw; the class silently spins) — making the `setX`/`untrack` encapsulation MORE load-bearing (silent failure, not loud).
- The destructure trap (CLAUDE.md "Context Destructuring Rule") survives the class conversion unchanged (spike 019/020) — consumers must still read `ctx.X`, never destructure reactive accessors.
- Frontend-only scope (`apps/frontend/src/**`); packages untouched. Phase numbering continues from v2.12 (last phase 105) → starts at **Phase 106** (no reset).

## Previous: v2.11 Svelte 5 Runes Migration + View Transitions

**Status:** ✅ SHIPPED 2026-06-07. 7 phases (95-101), 22 plans, 42 tasks across 4 days. Audit verdict `tech_debt` (no blockers): **22/20 requirements satisfied + 18/18 cross-phase integration seams wired + 3/3 E2E flows complete.** Milestone-close green gate PASSED — full E2E **84/0** + full unit green + a11y-smoke 10/10 + 3× targeted determinism. Phase numbering continued from v2.10's last phase (94); started at Phase 95 (no reset). Full record: `.planning/MILESTONES.md` + `.planning/milestones/v2.11-MILESTONE-AUDIT.md`.

**Delivered:** Every legacy `svelte/store` bridge in the frontend is retired for idiomatic Svelte 5 runes (zero runtime `svelte/store` imports in `lib/contexts/**` + `routes/**`, ESLint-guarded), plus the View Transitions cross-fade + WCAG 2.1 AA navigation-a11y that closes the perceived "redraw on Q→Q", and the 2 quarantined `perm-per-app-notifications` E2E tests re-enabled. The Phase 101 gate surfaced + fixed 7 rune-migration regressions before going green. No active milestone — next is `/gsd-new-milestone`.

**Original goal (as framed 2026-06-04):** Retire every remaining legacy `svelte/store` bridge in the frontend in favor of idiomatic Svelte 5 runes, and ship the View Transitions + a11y navigation fix — closing the last store-bridge debt and the perceived "redraw on Q→Q".

**Target features:**

- **Domain A — Rune migration (4 waves, spikes 001–012):** Wave 1 Tier-1 leaf contexts (appContext + SSR-gap fix, dataContext, voter/candidate answer stores, layout-overlay registry, popupStore) → Wave 2 Tier-2 bridges (survey, tracking, voterContext, candidateContext) + `runeSessionStorage` helper → Wave 3 getRoute migration + consumer codemod over ~179 `.svelte` files (146 `$store.X` + 134 `$getRoute(opts)` sites) → Wave 4 cleanup deletes (`persistedState`, `StackedState`, `Readable<T>` types).
- **Domain B — Navigation + View Transitions + a11y (2 waves, spikes 013–016):** Wave A root-layout View Transitions (`onNavigate` + `startViewTransition`) + `aria-live` route announcer + `afterNavigate(focus)` + reduced-motion belt-and-braces + `view-transition-name`s → Wave B `/questions` unified-layout-with-empty-leaf + `{#key question.type}`.
- **Suite re-enable:** un-quarantine the 2 `perm-per-app-notifications` E2E tests (explicitly gated on this migration).

**Key context:**

- Backed by the `spike-findings-voting-advice-application-gsd` skill — 16 browser-verified spikes; design research is **already done** with non-negotiable requirements (no `svelte/store` in migrated contexts; no `$store.X` template auto-subscribe; `untrack()` around write-after-read; appSettings/appCustomization merge at `$state` init to fix the real SSR gap; pure `mergeAppSettings`; token-keyed overlay registry; destructure-trap preserved per the CLAUDE.md rule).
- The Wave 3 codemod surfaces a real **AdminNav production bug** (`destructure of isAuthenticated`) + an `adminContext.svelte.ts:97` spread-of-context anti-pattern to fix.
- `matchStore` + `nominationAndQuestionStore` are already rune-native — zero migration work (spike 004).
- Domain B is additive/independent of Domain A — sequencing is flexible (can ship before, after, or alongside).

## Current State

**Active milestone: v2.15 Trustworthy Foundations — Guards, Seed Data & CI Coverage** (started 2026-08-12). v2.14 SHIPPED 2026-08-12 — 19 phases (118-136), 101 plans, 58/58 requirements. That milestone ended by turning inward: Phases 134-136 closed three confirmed user-facing defects, converted recorded coverage limits into standing guards, and swept the whole suite for guards that could not fail. The organising idea — *an assertion that cannot fail is worse than no assertion* — required every guard to be observed FAILING against an injected regression before acceptance, which caught a self-defeating i18n scanner design, a perf budget blind to a 10× regression, eleven subset matchers a no-op filter satisfied, a visual-regression project non-functional since v1.2, and a port-identity check a foreign dev server passed. **v2.15 finishes that work**: it takes the four items queued in ROADMAP §Backlog at v2.14 close (visual-gate sensitivity floor, five packages outside `test:unit`, candidate-app axe/raw-key blind sites, Google-Fonts egress inside a blocking gate) and adds nine more scaffolding gaps found in a backlog scan — the fake-guard sweep's ten unremediated findings, the defeatable E2E port-identity preflight, the narrowly-scoped `svelte/store` ESLint guard, loose dev-seed template typing, the broken `default` seed template, an uninvoked SQL lint script, absent secrets scanning, and RPC return types that declare nullable columns non-null. It also discharges DEF-135-04, the one standing waiver against the cardinal E2E rule — **done 2026-08-14 in Phase 138**, unrenewed and with no successor waiver, on a named root cause plus a negative-control pair plus 16 consecutive full-suite runs; the cardinal E2E rule is back in force with no standing exception. **Phase 139 complete 2026-08-14** discharged the sweep's single-source confidence caveat (ASSERT-01): each of the fifteen single-source findings — F15-A/B/C, F16, F17, F18, F19a/b/c and the six F20 rows — now carries an independent verdict backed by an executed injection run, recorded in `139-VERDICTS.md`. **15 confirmed, 0 withdrawn**, so no downstream scope shrank; propagation was checked against all three criterion-4 targets and recorded as inspected-and-unchanged. The phase shipped zero product code by design and left the source tree byte-identical. Remediation of the confirmed findings remains open and is owned by Phases 140/142. Purpose, in the operator's words: *get the scaffolding and test coverage right so development can proceed relying on those checks.* Phase numbering continues from 136 → starts at **Phase 137**.

<details>
<summary>v2.14 execution detail (historical)</summary>

**v2.14 E2E Coverage Expansion + Svelte 5 Idiom Polish + svelte-check Zero — ACTIVE (started 2026-06-14).** Requirements + roadmap locked; execution underway. **Phase 132 (Milestone-Close Green Gate + svelte-check Zero Flip) complete 2026-07-23** — HARDN-02 + TYPE-10 validated across 4 plans (3 planned + gap-closure 132-04): the escalated `candidate-journey:661` cold-start flake FIXED at source (additive step-13.5 `waitForURL` post-submit settle, 5/5 isolated + proven under the full-DAG gate run); the svelte-check gate flipped to **0-absolute** (`--fail-on-warnings` on the shared frontend `check` script + new blocking CI step in `main.yaml` after shared-module build + `.env` cp; negative control proven — 1 warning → exit 1); 20 pre-existing clean-tree `lint:check` errors surfaced by the close full re-lint (hooksPath bypass + turbo lint-cache masking, drift from phases 92–129) remediated behavior-neutrally in gap plan 132-04 (8 files, every `expect()` byte-identical). **Milestone-close green gate PASSED — full E2E 129/0/0 × 3 consecutive cold-start runs** (fresh `:5173` + clean DB per run, local `workers:6` profile) + static gates (build 14/14, unit 759+444, lint 0, svelte-check 0/0 across 2676 files) recorded in `132-MILESTONE-CLOSE-ANCHOR.md` (v2.13 shape: 3× run table with per-run provenance + discarded-run log for 2 storage-502 wedge recoveries + no-skip grep). One mid-gate flake root-caused + fixed with the count honestly restarted at 0 (the documented `elections-continue-stall`: unbounded elections/constituencies-continue waits in `advanceVoterFlow` bounded to `TIMEOUTS.slowPage` + hard-nav fallback; todo filed FIXED). Both `resolves_phase: 132` todos terminally disposed → `todos/completed/`. Verified 13/14 → 14/14 (the single gap — a stale ROADMAP Progress-table row — closed same-session via the registered `phase.complete` handler, addendum in 132-VERIFICATION.md); code review 0 critical / 1 warning / 2 info (advisory WR-01: the `advanceVoterFlow` hard-nav fallback can bypass a genuine Continue-button regression — URL-guard fix supplied in `132-REVIEW.md`, carried as review debt to next-milestone triage). **All 48 v2.14 requirements complete — milestone ready for `/gsd-complete-milestone`.** **Phase 131 (E2E Reliability Hardening — Deferred Flake/Race Triage) complete 2026-07-22** — HARDN-01 validated across 5 serialized plans (single-:5173 constraint honored): all 7 `resolves_phase: 131` todos terminally disposed, 0 pending — #7 `perm-hide-election-tags` FIXED at the helper class (`navigateToFirstQuestion` terminal answer-option settle after `waitForURL`, 3× cold-start green 81/81/81 + D-10 5-consumer regression 89/0/0) and #4 feedback-persistence FIXED by ADDing the missing cancel→reopen text-persistence HARD assertion (test 1b in `perm-show-feedback-survey.spec.ts` — the `bind:this` keep-mounted contract confirmed load-bearing, parity gap closed per prohibition P1); #1 party-drawer, #2 qspec cold-start, #3 popup-hydration, #5 not-located, #6 notifications CLOSED-AS-STALE with this-phase-dated 3× cold-start evidence + parity checks at cited line anchors (`cold-entry-dataroot.spec.ts` 3× cited once as the shared Phase-117 resolver, D-01 dedup). Zero new `test.skip`; CI clean of the deleted skip mechanism (OQ 7.3 grep); targeted 3× phase gate GATE-GREEN 15/15; suite left green for Phase 132's full gate. Verified 5/5 must-haves (all 11 post-fix evidence artifacts independently inspected, incl. one honestly-annotated contaminated run). Code review 0 critical / 2 warning / 1 info (advisory: WR-01 `TIMEOUTS.element` 2s budget on a redirect re-mount boundary — `TIMEOUTS.page` semantically correct; WR-02 test-1b raw testid literals not centralized in `testIds.ts`). One NEW `candidate-journey.spec.ts:661` cold-start load-contention flake surfaced by the with-deps gate, reproduced-in-isolation 2/2 green, filed as `resolves_phase: 132` todo + escalated per D-07 (no skip, no retry-until-green). Harness learnings for future E2E phases: repeated `db:reset` storage-502 wedge recovery = `yarn db:stop && yarn db:start && yarn db:reset` then assert `public-assets` bucket (container restarts desync config.toml buckets); NEVER bare `npx supabase start` from repo root (boots a foreign project off root `supabase/config.toml`, steals :54322). Next: Phase 132 (milestone-close green gate + svelte-check zero flip, HARDN-02 + TYPE-10). **Phase 130 (E2E Specs — New-Feature Coverage) complete 2026-07-19** — EQTYP-01/02/03 + EFLOW-02 validated across 6 plans in 3 waves, specs-only (commit-audit-confirmed zero product/seed changes): value-parametrized `answerNumberScale` slider driver + drawer display assertions proven by a dedicated `@probe` smoke; candidate multipleText fill + verbatim round-trip; voter-journey matching-incorporation (100%-first-card) + number-scale min/mid boundary matching; NEW `voter-alliance.spec.ts` (EPERM-03 presence rider, clickable member children with drawer-identity proof, member-orgs drawer, EPERM-04 tab control) + NEW `voter-nominations.spec.ts` (UNBLK-04 rider, D-01 dedicated leaf) — both proven-to-run in `--list`; candidate type-specific opinion contracts (18.5 multi-choice incl. D-07 save gating, 18.6 D-02 categorical/boolean tightening). D-05 determinism gate: full suite green **3/3 consecutive** (128/0/0 each, fresh :5173 + clean DB per run; count restarted after a root-caused loop-entry fixture race fix) + a 4th independent verifier re-run 128/0/0. Verified 5/5 success criteria. Code review 0 blocker / 5 warning / 3 info (advisory); WR-01 (new base-only leaf projects missing from the perm-setup dependency gate — latent preclear race, masked 4/4 runs) routed to Phase 131 triage. Two pre-existing product bugs discovered + deferred per specs-only prohibition (multi-choice helper i18n raw-key gap from 129-06's runtime-catalog miss; boolean falsy-guard hides saved `false` on candidate overview) — logged in `deferred-items.md` + STATE blocker. Suite now 128 tests. Next: Phase 131 (E2E reliability hardening — deferred flake/race triage, HARDN-01). **Phase 129 (New-Feature Build — Question Inputs + Alliance Render + Nominations Fetch) complete 2026-07-18** — UNBLK-01/02/04/05/06 validated across 9 plans: MultipleTextInput row-list (QuestionInput dispatch + minItems/maxItems + i18n ×7), NumberScaleInput slider + `isNumberQuestion` matching dispatch + customData min/max Supabase bridge, multi-choice categorical variant end-to-end (MultipleChoiceCategoricalQuestion matching trio + QuestionChoices checkbox multi-select + dev-seed authoring incl. `qu-opin-base-7-multichoice` in e2e/base), `/nominations` loader question-data fetch parity, alliance card + member-orgs drawer in voter results. Gap-closure 129-09 sealed the D-07 voter persistence gap (out-of-range multi-choice selections never persisted — existence-guarded delete; synchronous `$bindable` validity assignment in the multi-choice onChange wrapper; `nextLabel` ANDs validity; wipe-proof question-keyed untracked checkbox seed + delete-epoch `{#key}` remount; shared `isMultiChoiceCountValid` helper + 17 unit tests). Re-verified 5/5 must-haves (independent source trace + live journey-spec runs on fresh seed); full E2E **125/0/0**; unit 759; `yarn check` 0/0; code review post-closure: prior WR-01 confirmed resolved, 1 pre-existing critical surfaced (radio-branch Space/Enter double-dispatch, v1.3-era, advisory — E2E-invisible since fixtures click) + 2 warning / 3 info. 3 backlog todos auto-closed (multi-choice variant, multiple-text input, nominations fetch). Next: Phase 130 (E2E specs — new-feature coverage). **Phase 128 (svelte-check → 0 — Long-Tail, Tests & Docs) complete 2026-07-17** — TYPE-07/08/09 validated: the final 24 frontend errors + both a11y warnings cleared — the serverClient/AdapterConfig seam (13 errors, one root cause) fixed via typed-`SupabaseAdapterConfig` locals after the executor proved the mixin's return-type annotation erases its widened `init` override; password-API type-truth (`currentPassword` optional at the AuthContext wrapper — 2 other callers legitimately omit it; dead `confirmPasswordTestId` prop + dead testIds catalogue entry removed); 5 scattered singles (built-in TS 5.9 ViewTransition types adopted, `SendingStatus` 'default', dead entity-type branch collapsed, 2× numeric tabindex); `_spikes-020-class-conversion/` deleted (zero importers, findings preserved); both a11y warnings source-fixed. **Monorepo svelte-check now 0 errors / 0 warnings** (frontend 24/1→0/0, docs 0/1→0/0). D-07 gate green: build 14/14 + unit 19/19 + full E2E **125/0/0**. Post-phase code review (0 blocker / 5 warning / 4 info) --fix pass upgraded the Term.svelte fix to a proper W3C APG **toggletip** (real inline `<button>`, click toggle, Escape-dismiss in place — closes WCAG 4.1.2 + pre-existing 1.4.13) and fixed a wrong error-string; the review's WR-03 "sentinel bug" fix was FALSIFIED by E2E (the `findIndex === -1` fall-through is load-bearing post-save routing — reads inside the helper ARE tracked by `$derived.by`) and reverted with in-source documentation; trusted re-run 125/0/0. UAT 1/1 passed (manual toggletip sanity); SECURITY.md verified (11 threats, all closed, threats_open 0). Dev-seed default template now puts `customData.terms` on 1/5 of questions so the Term popup renders in demo data. TYPE workstream clearing DONE — Phase 132 flips the absolute gate. Next: Phase 129 (New-Feature Build — question inputs + alliance render + nominations fetch, UNBLK-01/02/04/05/06). **Phase 127 (svelte-check → 0 — Adapter Layer & Contexts) complete 2026-07-16** — TYPE-05/06 validated: all 18 context-layer errors cleared at their single root cause (`prepareDataWriter` param retyped `Promise<UniversalDataWriter>` → synchronous `UniversalDataWriter`, function kept async so all 11 `.then()`/`await` sites are untouched; misleading `dataWriterPromise` bindings renamed to `dataWriter` across authContext/adminContext/candidateContext + candidateUserDataState incl. the mandatory test-fallout fix), `interface JobMessage` flipped to a structurally-identical type alias (Json assignability — both `admin_jobs` insert sites fixed at source), and the two writer residuals cleared (redundant `['Row']` index dropped — annotation removed entirely after the plan-prescribed bare `Tables<'nominations'>` proved too wide for the 7-column select (documented Rule-3 deviation); ONE documented `as Json` cast at the `upsert_answers` RPC boundary). svelte-check **46 → exactly 24 / 1 warning** (all 5 target production files at 0; the 24 residuals are Phase-128 scope, deliberately not over-fixed per D-04). D-06 gate green: build 14/14 + unit 19/19 tasks + full E2E **125/0/0** (trusted run 2; run 1 flaked once on `perm-hide-election-tags` — navigation-timing race, evidence-checked as not-a-regression, flagged for Phase 131 triage). Verified 8/8 must-haves (live svelte-check reproduction); code review 0 critical (1 warning / 4 info, advisory — WR-01 now-unreachable null-guard in prepareDataWriter; IN-01 8 out-of-scope importers still alias `dataWriterPromise`, follow-up sweep candidate). Next in the TYPE workstream: Phase 128 (long-tail + tests + docs, TYPE-07/08/09). **Phase 126 (svelte-check → 0 — supabaseDataProvider) complete 2026-07-16** — TYPE-04 validated: the stale generated Supabase types regenerated in one atomic commit (`get_nominations` RPC now fully typed with a 32-column Returns matching `503-entity-rpcs.sql`; regen alone cleared 133→50 incl. ~9 Phase-127-scope writer errors — honest cross-file blast radius, documented), `_getNominationData` fully typed (RPC-arg null→undefined coercion, dead-cast cleanup, genuine no-cast entity-variant narrowing; the question site keeps ONE documented `as AnyQuestionVariantData`, no double-casts anywhere), `toDataObject` generified backward-compatibly (`<TRow extends Record<string, unknown> = ...>`, delta-0, Phase-127 call sites untouched), and the inert `declare module 'qs'` shim deleted (folded todo, byte-identical output). svelte-check **133 → exactly 46** (target file at 0; the 10 `supabaseDataProvider.test.ts` errors are Phase-128 scope). D-06 gate green: build 14/14 + unit 19/19 tasks + full E2E **125/0/0**. Verified 8/8 must-haves; code review 0 critical (2 warning / 3 info, advisory — WR-01 pre-existing unfiltered-questions edge, WR-02 latent null-guard consistency). Regen surfaced a `parent_nomination_id` RPC nullability gap (non-null in generated Returns, semantically nullable) — compensated with a documented cast; worth a future SQL RETURNS-TABLE nullability audit. Next in the TYPE workstream: Phase 127 (adapter layer + contexts, TYPE-05/06). **Phase 125 (svelte-check → 0 — Trivial Tier) complete 2026-07-15** — TYPE-01/02/03 validated: `@types/qs@^6.15.0` added (real types, no shim; 8 qs errors cleared), the dead `cookies` arg removed from all 6 admin-jobs `+server.ts` routes (`getUserData` untouched; auth gate byte-identical), and `_spikes-017-019/` deleted (522 lines; `_spikes-020` untouched). svelte-check **151 → exactly 133** (−18, per-cluster zero, no net-new). D-04 gate green: build 14/14 + unit 758 + full E2E **125/0/0**. Verified 12/12 must-haves; code review 0 critical (1 warning / 2 info, all pre-existing). Follow-up todo filed: remove the inert `declare module 'qs'` shim in `global.d.ts`. Next in the TYPE workstream: Phase 126 (supabaseDataProvider, 79 errors). **Phase 123 (Svelte 5 Idiom Polish — Lifecycle & Reactive-State) complete 2026-06-18** — RUNES-01/02/05: the two context bugs fixed (`entityType` added to the blocks-path `getApplicableQuestions` at `candidateContext.svelte.ts:378`; tri-state `!== undefined` guards so `userData.save()` no longer drops `termsOfUseAccepted: null`), plus a lifecycle + reactive-`let` audit-and-document workstream (0 migrations / 25 documented LEAVE under the conservative D-04 posture — recorded in `123-LIFECYCLE-DISPOSITIONS.md`). D-03 acceptance gate green: build 14/14 + unit 769/769 + svelte-check 151 err / 1 warn (delta 0 vs pinned baseline) + full E2E 125/125. Verified 4/4 must-haves. Next: Phase 124 lock-in + visual verification (RUNES-03/04). Three workstreams: (1) extend the E2E suite to comprehensive feature × settings coverage (Admin excluded) incl. coverage-unblocking product work (multi-text + multi-choice inputs, default-seed + nominations-route fixes) and reliability hardening of deferred flakes; (2) finish Svelte 5 idiom polish (`onMount`→`$effect`, reactive `let`→`$state`, app-wide store-guard, visual verification); (3) clear `apps/frontend` svelte-check 151 → 0 (incl. admin type errors). Grounded by a 4-agent prep audit; phases start at 118. See Current Milestone section + `.planning/REQUIREMENTS.md` + `.planning/ROADMAP.md`.

</details>

**v2.13 Context-as-Class Migration SHIPPED 2026-06-13.** 12 phases (106-117), 34 plans; 15/15 v1 requirements satisfied; milestone-close green gate green (full E2E 95/95 ×3 fresh-server + unit 766+450 + typecheck 0-net-new + lint). Every remaining frontend reactive context is now a Svelte 5 class; the `reactiveFoo`/`Foo` duplicate handles + Phase-102 `_poc*` scaffolding removed; `appSettings`/`dataRoot`/`locale` flattened to bare reactive accessors; the rune-native `*Store` identifiers renamed to `*State` (server `jobStore` + `cookieStore` mock excepted); the last `svelte/store` (`videoPreferences`) converted with the ESLint guard widened tree-wide. Phase 117 fixed a real `$derived(ctx.dataRoot)` cold-entry reactivity bug the gate surfaced (see CLAUDE.md carve-out + Spike 024). **No active milestone — next is `/gsd-new-milestone`** (~52 standing backlog todos carried forward; triage via `/gsd-review-backlog`). Full record: `.planning/MILESTONES.md` + `.planning/milestones/v2.13-ROADMAP.md` + `.planning/milestones/v2.13-REQUIREMENTS.md`.

**v2.13 Context-as-Class Migration started 2026-06-12 — superseded the attempted v2.12 Runes-Native Cleanup.** v2.12 reached Phase 102 (Handle-Idiom Spike, complete) + Phase 103 (`.current` codemod, 1/2 plans) before a follow-on spike line (017–023) + `CONTEXT-MEMBER-AUDIT.md` proved the deeper move — **turn each context into a Svelte 5 class** — and LOCKED it 2026-06-12. The class `$state` field subsumes Phase 102's get/set-accessor + plain-getter idiom and collapses the `{ current, instance }` split (spike 017), so the Phase 103 handle codemod was abandoned and the migration restarted as v2.13. **3 production contexts are already converted & committed as proof** (`dataContext` + `filterContext` Group-C version-bridge + `darkMode` Group-B primitive) — green on svelte-check (151/0, zero new), unit (85/85), and SSR build, with zero consumer churn (`spikes/CONTEXT-CLASS-PROOF.md`). v2.12 archived as superseded (`milestones/v2.12-*`, `milestones/v2.12-phases/`); phase numbering continues at **Phase 106**. The v2.13 milestone absorbs v2.12's still-valid Store→State rename + straggler clearance + green gate at its end, and additionally drops the `reactiveFoo`/`Foo` duplicate handles and the Phase-102 `_poc*` scaffolding. Next: requirements → roadmap → `/gsd-plan-phase 106`.

**v2.11 Svelte 5 Runes Migration + View Transitions shipped 2026-06-07.** 7 phases (95-101), 22 plans, 42 tasks across 4 days. Audit `tech_debt` (no blockers); 22/22 reqs + 18/18 integration seams + 3/3 flows; milestone-close green gate 84/0 E2E + unit green + a11y-smoke 10/10 + 3× determinism. Retired every legacy `svelte/store` bridge for idiomatic Svelte 5 runes (Domain A, 4 waves: Tier-1 contexts → Tier-2 bridges → ~278-site consumer codemod → cleanup deletes + ESLint guard), shipped the View Transitions cross-fade + WCAG 2.1 AA navigation-a11y (Domain B: `onNavigate`/`startViewTransition` + `aria-live` route announcer via `routeTitle` signal + `afterNavigate` focus reset + dual-layer reduced-motion + `/questions` unified-layout-with-empty-leaf + `{#key question.type}` remount), and re-enabled the 2 `perm-per-app-notifications` tests. Surfaced the real AdminNav destructure + adminContext spread production bugs and fixed them. **No active milestone — next is `/gsd-new-milestone`** (49+ standing backlog todos carried forward; triage via `/gsd-review-backlog`).

**v2.10 Test Reliability + A11y Compliance + All-Green Suite shipped 2026-06-04.** 19 phases (79-94), 66 plans, 140 tasks across ~23 days. Audit verdict `tech_debt` (no blockers). Delivered: determinism recovery (candidate-profile cascading-race fix; imgproxy decouple DATA_RACE 15→3; variant-cascade RCA), WCAG 2.1 AA compliance (5 first-run axe violations fixed at root + email/url/required-empty validation cells), and a complete E2E catalog overhaul (mega-journey pattern, 22-step candidate-journey, 12-file candidate fixture library, TIR5/TIR6 permutation specs, `typecheck:tests` gate + `no-restricted-locators` guard, role-based fixture/setup reorg + `e2e/base` seed consolidation, final de-planning polish). **Final suite human-verified 82 passed / 2 skipped** (the 2 = intentional `perm-per-app-notifications` quarantine, re-enable after the Svelte 5 runes migration). Package scripts harmonised at close: `db:*` = DB-only, `dev:*` = full-stack, `supabase:*` + deprecated `dev:*` aliases removed. Next milestone: **Svelte 5 runes migration** (see the `spike-findings-voting-advice-application-gsd` skill).

---

_Earlier milestone detail (retained for history):_

**v2.6 Svelte 5 Migration Cleanup shipped 2026-04-28.** 5 phases (60-64), 18 plans, 48 tasks across 4 days (137 commits). Delivered:

- Runes-mode migration of the last two legacy layouts: root `+layout.svelte` and `candidate/(protected)/+layout.svelte` — both refactored from the hydration-unsafe `$effect + Promise.all(...).then()` pattern to a pure `$derived.by` discriminated-union validity check + a dedicated `$effect` for `$dataRoot` / `userData.init` batching. SSR microtask race eliminated; protected-layout stuck-at-`<Loading />` fixed.
- `PopupRenderer` wrapper deleted atomically — inline popup rendering via `{@const Component = item.component}` + `<Component ...>` works under Svelte 5 runes on full-page SSR+hydration; D-09 `voter-popup-hydration.spec.ts` E2E proves it.
- Voter-app question flow: BooleanQuestion renderer (`isBooleanQuestion` type guard + `OpinionQuestionInput` 2-button branch); candidate result-detail boolean match-breakdown via shared dispatch; category-selection migrated from `sessionStorageWritable` to pure `$state<Array<Id>>` with default-all-checked seeding; candidate-questions reactivity restored via push-based `$state + $effect` mirror replacing the pull-chain `$derived.by` helper-store chain (8 direct + 18 cascade tests unblocked).
- Results page consolidated: `EntityListControls` + `EntityList` merged into `EntityListWithControls`; `filterContext` (Symbol-keyed module with `$state` version counter that bridges `FilterGroup.onChange → $derived` consumers, scoped per `(electionId, entityTypePlural)` tuple); single 4-segment optional-param route `/results/[electionId]/[[entityTypePlural]]/[[entityTypeSingular]]/[[id]]` with typed American-spelled param matchers; coupling-guard `+page.ts` 307-redirects malformed URLs; drawer-first DOM source order + `content-visibility: auto` for cold-deeplink paint.
- Phase 64 (Phase 62-bis) closed the parity gate: 6 silent `test.skip(true)` voter-results paths converted to `expect.poll` hard assertions (D-11); supabase adapter now reverse-fills nomination parent → children id arrays (closes the "empty parties tab" + cross-type drawer gaps); 4-layer reactivity-cascade fix (content-equality guards on `selectedElections`/`selectedConstituencies` `$state` reassignment + ref-equality guards on `appSettingsValue`/`appCustomizationValue` + `noScroll: true` on `goto()` for drawer close + `void fctx.version` subscription on `numActiveFilters`); 9-step manual smoke approved 9/9; 50+ pre-existing svelte-compiler warnings cleared across 5 categories.
- Default seed densified mid-Phase-64 to 5 constituencies × 8 parties × matrix-distributed candidates (327 total) so the parties tab and categorical-question filter axes are realistically exercisable in dev.
- Dev-seed e2e template now ships its own `app_settings.fixed[]` block — `mergeSettings` + `DeepPartial` hoisted from frontend `utils/merge.ts` to `@openvaa/app-shared` as a tested shared utility; 4 legacy `updateAppSettings(...)` calls retired (~60 lines).
- v2.6 anchor parity gate: PARITY GATE: PASS at HEAD `2c7ad2dea` (the post-v2.6 baseline regenerated in Plan 64-03). Imgproxy intermittent crash remains acknowledged infrastructure debt (out of scope; fixable with `supabase stop && supabase start`).

**Historical context (pre-v2.6):** v2.5 (2026-04-24) shipped `@openvaa/dev-seed` (14 generators, latent-factor answer model, default + e2e templates, parity gate vs SHA `f09daea34`). v2.4 (2026-03-28) shipped the full Svelte 5 rewrite (global runes mode, 167 opt-ins removed, 141 components on direct property access). v2.3 delivered Idura FTN bank auth + IdentityProvider abstraction. v2.2 paused (Deno feasibility validated, evaluation deferred).

Known infrastructure issue: local imgproxy Docker container crashes intermittently (502 on image upload) — not a code issue, fix with `supabase stop && supabase start`.

## Previous: v2.9 E2E Coverage + Suite Determinism (2026-05-12)

**Delivered:** 6 phases (73-78), 32 plans, 89 tasks across 3 days. Audit verdict: `tech_debt` — 24/24 requirements satisfied (12 PASS + 12 PASS-WITH-DEFERRAL); 8 v2.10+ candidate todos filed for routed deferrals.

- **Phase 73 (DETERM-01/02/03):** Skip-modifier sweep (0 `test.skip(true, …)` remaining); 19 data-loading races investigated + fixed deterministically; 98 `playwright/*` warnings resolved via mechanical sweeps (no-networkidle / no-raw-locators) + voter/candidate-spec rewrites (no-conditional-in-test). 3-run cold-start SHA-identical at `e2e56e73fa42…`; lint-gate bumped warn→error.
- **Phase 74 (E2E-01..08):** 8 new spec surfaces in one phase. Multilocale translation surface (E2E-01); browse-without-match (E2E-02 + new `variant-low-minimum-answers` project); feedback persistence (E2E-03); 5-cell selector matrix (E2E-04 + 2 new variant projects); 4-case voter-vs-entity answer rendering (E2E-05); skip/delete/back CTA toggle (E2E-06); per-category SubMatch (E2E-07); locale switching (E2E-08).
- **Phase 75 (QSPEC-01 + QSPEC-02):** Permanent E2E user-story gates for Boolean opinion + single-choice categorical opinion (deduplicated against matching tests via unified dedup audit artifact); `walkToQuestion(page, sortOrder)` helper extracted; multi-choice deferred to follow-up todo.
- **Phase 76 (A11Y-01/02/03):** Profile validation rejection cells (image-type / image-size / name-too-long) + reload-persistence extension (displayName + bio + social link) + `@axe-core/playwright@4.11.3` integrated with `PLAYWRIGHT_A11Y` env-gated 6-route smoke. First-run baseline: 5 WCAG 2.1 AA violations across results + voter-detail-drawer (cite-and-fix routed to v2.10+).
- **Phase 77 (SETTINGS-01/02/03):** Per-toggle matrix on candidate-settings (10 wave-A cells) + filter-type matrix on voter-results (6 wave-B cells folding the filter-type-coverage source todo); `customData.allowOpen` display-side via new `variant-allowopen` project (LANDMINE-1 reframing — voter-authoring half is PRODUCT-GAP); per-question visibility + must-answer via new `variant-hidden-required` project chain (voter-hidden + candidate-required cells).
- **Phase 78 (CLEAN-01..05):** `dev:* → db:*` rename + new `dev:clean` cache wipe + `db:reset`/`db:reset-with-data` chain (8 deprecated aliases preserved through v2.10); voter-not-located `?next=` deferred-target redirect (5-cell E2E spec); 13 per-cast `// reason:` blocks + `setStore` cast elimination + CLAUDE.md Svelte warning-accepted format anchor; i18n wrapper tightened to `TranslationKey` union + `t.get` alias retired (E2E-08 Order B re-validation 5/5 PASS); `--likert-only` CLI flag added to `@openvaa/dev-seed` + 13 Phase 73 review findings + bonus CR-01 closed.

**Cross-phase contracts:** Phase 73 DATA_RACE pool (15 IMGPROXY-tied) preserved structurally through 78. Phase 75 PASS_LOCKED constants (47/15/33) preserved across 76/77/78 via three architectural-deferral decisions; constants regen DEFERRED-WITH-RATIONALE due to inherited candidate-profile cascading race (routed to v2.10+ as HIGH severity).

**Routed to v2.10+ (operator-approved):** candidate-profile cascading race (HIGH); A11Y-01 PRODUCT-GAP cells (email/url/required-empty); axe cite-and-fix (5 violations); SETTINGS-02 voter-authoring; SETTINGS-03 voter-required; FilterGroup OR-mode UI; voters-layout non-reactive topbar; constituency-filter PRODUCT-GAP (LOW).

**Out of scope (deferred to v2.10+):** Sharable URLs + multi-tenant pair (`results-url-refactor-followups` + `frontend-project-id-scoping`). Luxembourg + Danish VAA reconciliation (deltas unscoped).

## Previous: v2.8 Alliance Card + Frontend Hygiene Sweep (2026-05-10)

**Delivered:** 4 phases (69-72), 13 plans, ~37 tasks across 3 days. Closed v2.7's deferred Svelte 5 / typing / lint / packaging loose ends and finished the alliance card render path in one cohesive frontend hygiene + small-UI-feature milestone. Bundled parity gate PASSED across Phases 69+70+71.

- **Phase 69 (ALLIANCE-01):** Voter results "Alliances" tab renders working entity cards. EntityCard's "subentities" branch extended to handle `OBJECT_TYPE.AllianceNomination → OrganizationNomination` (was hard-coded `OrganizationNomination → CandidateNomination`); `cardContents.alliance` widened with `'organizations'` token; drawer-open path from alliance card works (info + member-orgs tabs; no opinions tab — alliances do not have own answers). Reconciles v2.7 SEED-01 SC-2 PASS-WITH-CONCERNS to PASS.
- **Phase 70 (WARN-01 + BIND-01):** Svelte 5 / SSR / a11y warning sweep across three categories — Cat A (`state_referenced_locally`, 9 sites) rewritten via Option A inline ignore-with-rationale preamble; Cat B (1 missing `{@render children()}` site in `WithPolling.svelte`) fixed via 3-part Snippet patch; Cat C (1 a11y `<label>` interactive-target) fixed via `<button type="button">`. Plus: 92 inline `// bind: keep —` rationale comments stripped from `apps/frontend/src/lib/**/*.svelte` (BIND-01 SC-4 grep gate satisfied 26 → 0 across 24 files). Workspace svelte-check ends at 0 warnings.
- **Phase 71 (TYPING-01):** 95 pre-existing `apps/frontend/` ESLint errors deferred under v2.7 Phase 68 Option C resolved. 67 `@typescript-eslint/no-explicit-any` errors fixed via real types (preferred) or `unknown` + runtime narrow + inline `// reason:` D-04 anchor (introduced fresh in this phase); 13 `naming-convention` + 11 `func-style` + 4 long-tail also resolved. Frontend lint baseline now 0 errors / 98 warnings (warnings out of scope — tracked as `2026-05-10-tests-playwright-hygiene-sweep` for v2.9 Phase A). Svelte-check baseline 159 errors (≤ 160 gate; net −1 incidental tightening). Verification: PASS-WITH-DEFERRAL (Playwright manual smoke deferred to bundled parity gate that subsequently PASSED).
- **Phase 72 (SHARED-01 + SHARED-02 + LINT-01):** `@openvaa/app-shared` normalised to match `core`/`data`/`matching`/`filters` paradigm (flat `src/index.ts` barrel, `tsconfig.json` extends shared-config, `tsup.config.ts`, no `.js` extensions on TS-internal relative imports — packages/README.md captures the canonical paradigm). `mergeSettings` re-export shim in `apps/frontend/src/lib/utils/merge.ts` retired (3 consumers re-pointed to `@openvaa/app-shared`). `@openvaa/supabase` lint-script disambiguated (`yarn supabase:lint` → `yarn supabase:lint:sql`; root `yarn lint:check` no longer invokes SQL linter). Same shape as v2.7 Phase 68 Dev-Tooling Trio.
- **Audit verdict:** parity gate PASS across the bundled smoke; all 7 v2.8 requirements wired end-to-end; `yarn build` + `yarn test:unit` + workspace svelte-check + frontend lint:check all green; v2.6 parity baseline `67p/1f/34c` holds at HEAD. Post-fix cleanup batches landed for Phase 69 + Phase 71. Carry-forward debt: 19 data-loading race E2E failures (PROJECT.md Future), 98 `playwright/*` warnings in `tests/`, `test.skip(true, …)` modifiers across the suite — all anchored as v2.9's "determinism first" phase.

**Out of scope (deferred to v2.9+):** E2E coverage workstream (now the v2.9 anchor — see Current Milestone above). Sharable URLs + multi-tenant pair (`results-url-refactor-followups` + `frontend-project-id-scoping`) deferred to v2.10. Luxembourg + Danish VAA reconciliation (`2026-05-10-incorporate-luxembourg-and-danish-vaa-changes`) deferred to a separate milestone; deltas unscoped.

## Last Shipped: v2.10 Test Reliability + A11y Compliance + All-Green Suite (2026-06-04)

**SHIPPED** — verdict `tech_debt` (no blockers). The milestone began as a 9-phase / 16-REQ effort (79-87: parity-regen + WCAG 2.1 AA + all-green pools) and was then **extended in-milestone through Phases 88-94** (E2E catalog audit → mega-journey refactor → candidate-journey reimplementation → TIR5/TIR6 permutations → infra hardening → fixture/setup/seed reorg → final de-planning polish). Final suite: **82 passed / 2 skipped**, human-verified 2026-06-04. Full record: `.planning/MILESTONES.md` + `.planning/milestones/v2.10-MILESTONE-AUDIT.md` (fresh 79-94 re-audit). The detailed original scope below is retained for history.

**Original goal (as framed 2026-05-12):** Restore Playwright suite parity-regen capability and reach WCAG 2.1 AA on the 2 axe-baselined routes by closing v2.9's HIGH/MEDIUM a11y + test-determinism deferrals **+ close the 2 test-reliability surfaces that Phase 79's DETERM-04 fix exposed (image-upload cascade + voter-app flakes)**.

**Target features (5-item scope; original 3 carry-forwards from v2.9 + 2 follow-ups added 2026-05-13 post-Phase-79-close):**

- ✓ **HIGH — Candidate-profile cascading race fix + parity-script regen.** Phase 79 SHIPPED 2026-05-13: URL-predicate fix at `candidate-profile.spec.ts:51` (RCA verdict — not the originally-hypothesized frontend race) + v2.10 anchor locked at SHA `ff0334f856…` (80 PASS_LOCKED + 15 DATA_RACE + 57 CASCADE; passed-with-deferral on SC #1 partial).
- **MEDIUM — A11Y axe cite-and-fix.** 5 first-run WCAG 2.1 AA violations across `/results` + voter-detail-drawer routes (3 distinct rule-IDs; 2 of 3 are shared-component fixes that resolve in both routes simultaneously). Phase 80.
- **MEDIUM — A11Y-01 PRODUCT-GAP cells.** Candidate profile field-validation negative paths: email-format + url-format + name-too-short / required-empty rejection assertions. Phases 81+82.
- **MEDIUM — Image-upload cascade resolution.** `should upload a profile image (CAND-03)` `waitForEvent('filechooser')` TIMEOUT cascade-skips 5 downstream tests in candidate-profile.spec.ts's serial describe block. Pre-existing failure, masked by the DETERM-04 registration cascade prior to Phase 79; surfaced in the post-fix baseline. Phase 83 (DETERM-06) — mitigations from todo §"Recommended approach": selector-drift fix / pre-filechooser delay / imgproxy re-enable.
- **MEDIUM — Voter-app flake stabilization.** `voter-matching > should show worst match candidate as last result` + `voter-detail > should open party detail drawer` flake ~33% across cold-start runs (verified across Phase 79's 6 captures). Both are in the v2.10 PASS_LOCKED roster (NOT IMGPROXY-tied; cannot be added to DATA_RACE pool per Phase 73 D-09 binding). Phase 83 (DETERM-07) — fix / deterministic-skip / FAILURE-CLASS routing decided at discuss-phase.

**Key context for v2.10:**

- Phase numbering continues from v2.9 last phase (78) → v2.10 starts at **Phase 79** and now extends through **Phase 83**.
- ✓ **Cross-cutting contract DELIVERED:** The cascading-race fix and the parity-script constants regen both landed in Phase 79. The v2.10 verification anchor is locked at SHA `ff0334f856…`; subsequent phases verify against it.
- **Phase 83 added 2026-05-13** post-Phase-79-close to absorb the 2 follow-up todos (`2026-05-13-candidate-profile-image-upload-cascade.md` + `2026-05-13-voter-matching-detail-flakes.md`) as in-milestone gap closure rather than re-deferring to v2.11+.
- **Phase 83 scope expanded 2026-05-13** post-Phase-82-close to also absorb the 3 advisory follow-ups from Phase 82's code review (WR-01 variant-hidden-required hygiene comment; IN-01 docstring count fix in candidate-profile-validation.spec.ts; IN-02 Phase 81 deferred +2 PASS_LOCKED backfill for A11Y-05+A11Y-06 in tests/scripts/diff-playwright-reports.ts). All 3 are low-LOC + milestone-close-appropriate; folding them into Phase 83 avoids opening a separate hygiene phase. Phase 83 is now framed as "Test Reliability Follow-ups + v2.10 Milestone-Close Hygiene".
- **Re-deferred to v2.11+** (need new UI/architecture work, not in v2.10 scope): SETTINGS-02 voter `answer.info` authoring; SETTINGS-03 voter `customData.required` enforcement; FilterGroup OR-mode UI; voters-layout non-reactive topbar/popup; constituency-filter PRODUCT-GAP.
- **Stale-but-resolved todos cleared at milestone start:** Expander state-referenced-locally + results-layout missing slot — both already landed in v2.8 Phase 70 via `// svelte-ignore` + `// reason:` accept-with-rationale (moved pending → done).
- Deprecated `dev:*` aliases scheduled for removal at v2.10 close (per Phase 78 Plan 01 SUMMARY).

## Requirements

### Validated

- ✓ SvelteKit 2 frontend with voter and candidate apps — existing
- ✓ Strapi v5 backend with Postgres — existing
- ✓ Matching algorithm package with multiple distance metrics — existing
- ✓ Entity filtering package — existing
- ✓ Shared data model package — existing
- ✓ App-shared settings and utilities package — existing
- ✓ Docker-based development environment — existing
- ✓ Internationalization support — existing
- ✓ Admin tools plugin (import/delete data) — existing
- ✓ Extensible, modular E2E testing framework with full coverage — v1.0
- ✓ Turborepo for cached, dependency-aware parallel builds — v1.1
- ✓ apps/ + packages/ monorepo directory convention — v1.1
- ✓ Changesets for automated versioning, changelogs, and release PRs — v1.1
- ✓ npm publishing readiness for core, data, matching, filters (tsup builds, metadata, verified) — v1.1
- ✓ Yarn 4.13 with dependency catalogs — v1.1
- ✓ Vercel remote caching in CI — v1.1
- ✓ Per-workspace lint/typecheck via Turborepo — v1.1
- ✓ Svelte 5 frontend infrastructure (fresh scaffold, Tailwind 4, DaisyUI 5) — v1.2
- ✓ Full dependency bump across monorepo (Node 22, Yarn catalog 30 entries) — v1.2
- ✓ Paraglide JS i18n with compile-time type safety and runtime override wrapper — v1.2
- ✓ OXC toolchain evaluation (deferred — Svelte template linting not supported) — v1.2
- ✓ Svelte 5 content migration — voter app and shared components fully runes-idiomatic — v1.3
- ✓ All leaf/container/route components use $props(), $derived, $effect, $bindable, snippet props — v1.3
- ✓ Zero legacy Svelte 4 patterns in voter app (no $:, on:event, <slot>, createEventDispatcher) — v1.3
- ✓ 26 voter-app E2E tests passing after migration — v1.3
- ✓ Svelte 5 candidate app migration — all 25 route files runes-idiomatic — v1.4
- ✓ Zero legacy Svelte 4 patterns in candidate app — v1.4
- ✓ Zero TypeScript errors in candidate app — v1.4
- ✓ All candidate-app E2E tests passing (20 tests across 5 files) — v1.4
- ✓ Supabase backend integrated (17 tables, 269 pgTAP tests, 3 Edge Functions) — v2.0
- ✓ Frontend Supabase adapter (DataProvider, DataWriter, AdminWriter, FeedbackWriter) — v2.0
- ✓ Auth migrated to Supabase cookie-based PKCE sessions — v2.0
- ✓ E2E tests migrated to SupabaseAdminClient and Mailpit — v2.0
- ✓ Schema reorganization verified (numbered files, p_ prefixes, public. qualifiers) — v2.0
- ✓ Strapi fully removed (262 files, 47,524 lines) — v2.0
- ✓ CI/CD updated (pgTAP, skill-drift-check, Supabase CLI E2E) — v2.0
- ✓ Claude Skills integrated (data, matching, filters, database) — v2.0
- ✓ Planning documents merged from parallel branch — v2.0
- ✓ Candidate registration email flow end-to-end (invite, Mailpit, session) — v2.1
- ✓ Candidate password reset email flow end-to-end (request, Mailpit, new password) — v2.1
- ✓ Fresh candidate registration with protected route access — v2.1
- ✓ Feedback popup reliable timing on results page — v2.1
- ✓ Provider abstraction layer (IdentityProvider interface, configurable claim mapping) — v2.3
- ✓ Idura FTN bank auth (server-side JAR, private_key_jwt token exchange) — v2.3
- ✓ Provider-agnostic /api/oidc/{authorize,token,callback} routes — v2.3
- ✓ identity-callback Edge Function with configurable identityMatchProp/extractClaims — v2.3
- ✓ Signicat backward compatibility (PKCE + client_secret flow unchanged) — v2.3
- ✓ 71 new unit tests for provider abstraction, JWE, JAR, Edge Function claims — v2.3
- ✓ Bank-auth E2E tests with @bank-auth tag (disabled by default) — v2.3
- ✓ Context system rewrite with Svelte 5 native reactivity ($state/$derived) — v2.4
- ✓ All remaining Svelte 4 route files migrated to runes (admin app + root layout) — v2.4
- ✓ Global runes mode enabled (compilerOptions.runes: true + dynamicCompileOptions for node_modules) — v2.4
- ✓ All 167 per-file runes opt-ins removed — v2.4
- ✓ 141 consumer components migrated to direct property access — v2.4
- ✓ @openvaa/dev-tools workspace with keygen + pem-to-jwk CLIs — post-v2.4
- ✓ Modular per-entity generator architecture (`@openvaa/dev-seed/src/generators/`) — v2.5
- ✓ Unified template model with smart defaults and mixed hand-authored + synthetic rows — v2.5
- ✓ Built-in default template and E2E template; custom templates loadable from any path — v2.5
- ✓ `generateTranslationsForAllLocales` flag honoring `staticSettings.supportedLocales` — v2.5
- ✓ CLI surface — `seed`, `seed:teardown`, root-level `yarn dev:reset-with-data` — v2.5
- ✓ `tests/seed-test-data.ts` rewritten on top of the new generator; legacy JSON fixtures retired — v2.5
- ✓ Matching-realistic synthetic candidate positions (party-axis clustering via latent-factor pipeline) — v2.5
- ✓ Optional deterministic `seed: number` for reproducible faker output — v2.5
- ✓ Root `+layout.svelte` migrated to Svelte 5 runes mode — `$props`, `$derived.by` discriminated-union validity, `{@render children()}`; no `export let`, no `$:`, no `<slot />` — v2.6
- ✓ Candidate `(protected)/+layout.svelte` renders post-hydration on full page loads — `Promise.all().then()` + `await tick()` pattern replaced with `$derived.by` 4-way `layoutState` + dedicated `$effect` for batched store mutations — v2.6
- ✓ `PopupRenderer` workaround removed — inline popup rendering via `{@const Component = ...}` + `<Component ...>` works under runes — v2.6
- ✓ Boolean-type questions render binary answer control in voter flow + candidate result-detail match-breakdown — v2.6
- ✓ Category-selection screen has default-all-checked seeding + reactive question-count derivation — v2.6
- ✓ Candidate-app question-list reactivity restored — testIds visible within Playwright timeout; 6 direct + 18 cascade tests pass — v2.6
- ✓ `EntityListControls` + `EntityList` merged into `EntityListWithControls`; infinite `$effect + filterGroup.onChange` loop replaced with `$derived` over a `$state` version counter — v2.6
- ✓ Voter results-page filters re-enabled; shared `filterContext` scoped per `(electionId, entityTypePlural)` tuple, exposed via `voterContext` getter for future LLM-chat integration — v2.6
- ✓ Empty `results/+page.svelte` removed; results list and entity-detail drawer share a 4-segment optional-param route with typed American-spelled param matchers; coupling-guard `+page.ts` 307-redirects malformed URLs; drawer-first paint via DOM source order + `content-visibility: auto` — v2.6
- ✓ E2E carry-forward pool measurably reduced from post-v2.5 baseline; `e2e` template ships `app_settings.fixed[]`; 4 legacy `updateAppSettings(...)` calls deleted; `mergeSettings` + `DeepPartial` hoisted to `@openvaa/app-shared` — v2.6
- ✓ 92 `bind:*` directives audited and justified across `apps/frontend/src/lib/**/*.svelte`; 2 `{#key}` annotations + 1 Pattern B keyed each + 6 reactive-accessor destructure rewrites; CLAUDE.md "Context Destructuring Rule (Svelte 5)" subsection codifies the v2.6 P61-03 hazard structurally — v2.7 (Phase 65)
- ✓ `supabaseDataProvider.ts` zero `as unknown as { ... }` casts over the v2.6 P64 reverse-fill pass; `InternalFlatNomination` defined once in a sibling `.types.ts` file and reused across the parent/child mapping loops — v2.7 (Phase 66)
- ✓ Default seed ships 2 alliances (Progressive Front + Conservative Bloc, invented neutral names) + 10 alliance-noms + 30/10 org-nom parent split; the v2.6 P64 supabase-adapter alliance reverse-fill of `organizationNominationIds` is empirically exercised on every dev-seed run; 3 cross-cutting bugs surfaced + fixed during smoke (AllianceNomination dual-emission constructor, partial seed `results` block wipe, missing optional-chain on cardContents reads) — v2.7 (Phase 67)
- ✓ Frontend autoreload composed via Turborepo `--watch` + Vite HMR over `dist/` (existing `yarn watch:shared`) + `vite-plugin-restart` for `.env`; root `yarn dev` script launches package watcher + Vite dev concurrently; `apps/frontend/README.md` Dev workflow section documents the contract — v2.7 (Phase 68 / DEVTOOLS-01)
- ✓ ESLint gains `eslint-plugin-unused-imports` + `no-restricted-imports` `$lib`-preference rule + paraglide `ignores`; new rules surface 0 violations; lint:fix auto-sweep applied. _(95 pre-existing apps/frontend errors deferred per user-approved Option C — v2.8 candidate)_ — v2.7 (Phase 68 / DEVTOOLS-02)
- ✓ Deno IDE scope corrected to `apps/supabase/supabase/functions` (doubled `supabase/`; CONTEXT.md D-03 had wrong path); 5 wrong package entries + phantom `_deno_shims/` removed; `.vscode/settings.json` tracked via `.gitignore` carve-out — v2.7 (Phase 68 / DEVTOOLS-03)
- ✓ Voter results "Alliances" tab renders working entity cards via EntityCard subentities-branch widening to handle `OBJECT_TYPE.AllianceNomination → OrganizationNomination`; `cardContents.alliance` widened with `'organizations'` token; alliance-detail drawer renders info + member-orgs tabs (no opinions tab — alliances do not own answers); reconciles v2.7 SEED-01 SC-2 PASS-WITH-CONCERNS to PASS — v2.8 (Phase 69 / ALLIANCE-01)
- ✓ Svelte 5 / SSR / a11y warning sweep across three categories — Cat A (`state_referenced_locally`, 9 sites) Option A inline ignore-with-rationale preamble; Cat B (1 missing `{@render children()}` in `WithPolling.svelte`) 3-part Snippet patch; Cat C (1 a11y `<label>` interactive-target) `<button type="button">` replacement; workspace svelte-check ends at 0 warnings — v2.8 (Phase 70 / WARN-01)
- ✓ 92 inline `// bind: keep —` rationale comments stripped from `apps/frontend/src/lib/**/*.svelte`; `bind:*` directives left untouched; rationale captured permanently in CLAUDE.md "Context Destructuring Rule (Svelte 5)" section; grep gate `git grep -nE "// bind: (keep\|ok\|justified)"` 26 → 0 across 24 files — v2.8 (Phase 70 / BIND-01)
- ✓ Frontend strict-typing cleanup — 95 pre-existing `apps/frontend/` ESLint errors (deferred under v2.7 Phase 68 Option C: 67 `no-explicit-any`, 13 `naming-convention`, 11 `func-style`, 4 long-tail) all resolved via real types or `unknown` + runtime narrow + inline `// reason:` D-04 anchor; frontend lint baseline 0 errors / 98 warnings (warnings → v2.9 Phase A); svelte-check 159 errors (≤ 160 gate, net −1 incidental tightening) — v2.8 (Phase 71 / TYPING-01)
- ✓ `@openvaa/app-shared` normalised to canonical core/data/matching/filters paradigm — flat `src/index.ts` barrel, `tsconfig.json` extends shared-config, `tsup.config.ts`, no `.js` extensions on TS-internal relative imports; `packages/README.md` captures the canonical paradigm anchor — v2.8 (Phase 72 / SHARED-01)
- ✓ `mergeSettings` re-export shim in `apps/frontend/src/lib/utils/merge.ts` retired; consumers re-pointed to `@openvaa/app-shared` directly; `git grep -nE "from ['\"]\\$lib/utils/merge['\"]"` returns 0 matches — v2.8 (Phase 72 / SHARED-02)
- ✓ `@openvaa/supabase` lint-script disambiguated — `yarn supabase:lint` → `yarn supabase:lint:sql`; root `yarn lint:check` no longer invokes SQL linter; turbo task fan-out unaffected (script-existence-driven); CLAUDE.md Supabase Commands updated — v2.8 (Phase 72 / LINT-01)

- ✓ Determinism baseline — 0 `test.skip(true, …)` modifiers + 19 data-loading races resolved + 98 `playwright/*` warnings cleared; 3-run cold-start SHA-identical (`e2e56e73fa42…`) — v2.9 (Phase 73 / DETERM-01..03)
- ✓ High-leverage E2E coverage — multilocale translation surface, browse-without-match, feedback persistence, 5-cell selector matrix, 4-case voter-vs-entity answer rendering, skip/delete/back CTA toggle, per-category SubMatch, locale switching; +3 new Playwright variant projects — v2.9 (Phase 74 / E2E-01..08)
- ✓ Question-rendering specs — focused E2E user-story gates for Boolean opinion (QSPEC-01) + single-choice categorical opinion (QSPEC-02), deduplicated against matching tests via unified dedup audit; `walkToQuestion` helper extracted — v2.9 (Phase 75)
- ✓ Profile validation rejection paths + reload-persistence extension + `@axe-core/playwright@4.11.3` 6-route WCAG 2.1 AA smoke wired with `PLAYWRIGHT_A11Y` env-gate; first-run baseline: 5 violations across 2 routes (cite-and-fix → v2.10+) — v2.9 (Phase 76 / A11Y-01..03)
- ✓ `appSettings` / `appCustomization` per-toggle matrix — 10 wave-A cells + 6 wave-B filter-type cells folding the filter-type-coverage source todo; `customData.allowOpen` display-side coverage (LANDMINE-1 reframing — voter-authoring PRODUCT-GAP routed to v2.10+); per-question visibility + must-answer (voter-hidden + candidate-required cells; voter-required PRODUCT-GAP routed to v2.10+) — v2.9 (Phase 77 / SETTINGS-01..03)
- ✓ Cleanup hygiene bundle — `dev:* → db:*` rename + new `dev:clean` cache wipe + `db:reset`/`db:reset-with-data` chain (8 deprecated aliases preserved through v2.10); voter-not-located `?next=` redirect with URL-whitelist guard + 5-cell E2E spec; 13 per-cast `// reason:` blocks + `setStore` cast elimination + CLAUDE.md Svelte warning-accepted format anchor; i18n wrapper tightened to `TranslationKey` union; `--likert-only` CLI flag added to `@openvaa/dev-seed` (Path B voter-fixture race resolution); 14 Phase 73 review findings closed — v2.9 (Phase 78 / CLEAN-01..05)

- ✓ Determinism recovery (DETERM-04..15) — candidate-profile cascading-race fix; imgproxy decouple (DATA_RACE 15 → 3); variant-project cascade RCA + decouple; parity-script regen; v2.10 ship anchor — v2.10 (Phases 79/83/84/85/86/87)
- ✓ WCAG 2.1 AA compliance (A11Y-04..07) — 5 first-run axe violations fixed at root (Tabs `role=tablist` + Drawer/Button aria-labels); email/url/required-empty candidate-profile validation cells; per-rule + global-zero a11y regression gate — v2.10 (Phases 80/81/82)
- ✓ All-green E2E suite + catalog overhaul — mega-journey pattern; 22-step candidate-journey; 12-file candidate fixture library; TIR5/TIR6 permutation specs; `typecheck:tests` + `no-restricted-locators`; results-route 4-segment refactor; role-based fixture/setup reorg + `e2e/base` seed consolidation; final de-planning (82 passed / 2 skipped, human-verified 2026-06-04) — v2.10 (Phases 88-94)
- ✓ Package-script harmonisation — `db:*` = DB-only, `dev:*` = full-stack; `supabase:*` + deprecated `dev:*` aliases removed — v2.10 (close)

- ✓ Context rune migration (CTX-01..08) — appContext SSR-correct `$state`-init DB-override merge + pure `mergeAppSettings`; dataContext `current`/`instance` split (dropped `writable`+`get()` infinite-loop workaround); shared `localStorageState`/`sessionStorageState` helpers; popupStore + survey + trackingService pure-rune; rune-native `getRoute` (`$derived.by`); voterContext + candidateContext rune-native factories — v2.11 (Phases 95-97)
- ✓ Consumer migration (CONS-01..03) — ~278 consumer sites (146 `$store.X` + 134 `$getRoute(opts)`) mechanically rewritten via idempotent codemod in one atomic commit; AdminNav destructure + adminContext spread-of-context production bugs fixed — v2.11 (Phase 97)
- ✓ Store-bridge cleanup (CLEAN-01/02) — `StackedState` deleted, `persistedState` slimmed to rune-only core, `Readable<T>` dropped from type files, zero runtime `svelte/store` imports in `lib/contexts/**`+`routes/**`, ESLint guard blocks reintroduction — v2.11 (Phase 98)
- ✓ View Transitions (VT-01/02/03) — root-layout `onNavigate`→`startViewTransition` cross-fade across the expanded surface set; `view-transition-name`s; reduced-motion honored on both JS + CSS layers — v2.11 (Phase 99)
- ✓ Navigation a11y (NAVA11Y-01/02/03) — `aria-live` route announcer via `routeTitle` layout-context signal (localized per-route title, no opaque slug); `afterNavigate` focus reset with `preventScroll`; full WCAG 2.1 AA axe gate green (a11y-smoke 10/10) — v2.11 (Phase 99)
- ✓ Questions layout restructure (QLAYOUT-01/02) — `/questions` hoisted to unified-layout-with-empty-leaf (results-pattern parity); `{#key question.type}` variant remount; layout-owned answers survive Q→Q nav — v2.11 (Phase 100)
- ✓ Suite re-enable (SUITE-01) — 2 quarantined `perm-per-app-notifications` E2E tests un-quarantined + passing; full E2E 84/0 + unit green vs the v2.10 baseline — v2.11 (Phase 101)

- ✓ Context-as-class conversion (CLASS-01..07) — every remaining Svelte 5 reactive context in `lib/contexts/` is an idiomatic class (`$state`/`$derived` fields + arrow methods), converted lowest-blast-radius-first: Group F helpers (PopupStore/VideoController/SettingsOverlay/persistedState) → leaf contexts (auth/component + reconciled darkMode/data/filter proofs) → app producers (getRoute/survey/tracking/popupStore) → appContext orchestrator (spread-of-context fix + `_poc*` removal) → voterContext/candidateContext/adminContext orchestrators; destructure-trap contract preserved, SSR-correct appSettings merge intact — v2.13 (Phases 106-112)
- ✓ Handle flatten + de-duplication (FLATTEN-01/02) — `reactiveFoo`/`Foo` duplicate handle pairs collapsed to single reactive class fields; the spike-017 `{ current, instance }` dataRoot split removed; ~189 consumer `.current` reads flattened to bare class-field reads via an idempotent codemod; `appSettings`/`dataRoot`/`locale` are now bare reactive accessors; grep gate confirms zero `reactive*` duplicate handles — v2.13 (Phase 113)
- ✓ Store → State rename (RENAME-01/02) — all rune-native `*Store` symbols/files/types/tests renamed to `*State` (answerState, filterState, matchState, popupState, candidateUserDataState, question* + param + nomination clusters); server `jobStore` + `cookieStore` test mock documented as intentional exclusions; grep gate zero — v2.13 (Phase 114)
- ✓ Straggler clearance (SWEEP-01/02/03) — the last real `svelte/store` (`videoPreferences`) converted to a `$state` rune; stray `$: console.info` Svelte-4 reactive statement removed; `svelte/store` ESLint guard widened from `lib/contexts/**`+`routes/**` to the whole `apps/frontend/src/**` tree — v2.13 (Phase 115)
- ✓ Milestone-close green gate (GATE-01) — full E2E suite (incl. a11y-smoke + cold-entry-dataroot) + unit + typecheck + lint all green; **E2E 95/95 to the 3× determinism standard** (fresh server, clean DB); recorded as `116-MILESTONE-CLOSE-ANCHOR.md` — v2.13 (Phase 116)
- ✓ dataRoot cold-entry reactivity fix (COLD-01/02/03) — eliminated the `$derived(ctx.dataRoot)` intermediate-alias staleness on direct-URL (cold) entry (Svelte 5 referential-equality downstream-skip over the identity-stable `#version`-bridge accessor); 12-site direct-read codemod + CLAUDE.md carve-out + new `cold-entry-dataroot` E2E project + negative control; validated by Spike 024 (4/4) — v2.13 (Phase 117)

- ✓ Budget alarm (INFRA-15) — budget `openvaa-monthly`, 100 USD, alerts at 80 % actual and 100 % forecast; closed on the operator ruling accept-console-alert: the alert was seen triggered in the AWS Budgets console, and mail delivery to the operator is not observed — v2.17 (Phase 183)
- ✓ Managed IAM policies only (INFRA-17) — every permission the Terraform roots grant comes from an AWS-managed or customer-managed policy; `yarn lint:check` refuses an inline IAM policy (seen red once), and the account inventory's assert modes found no IAM user with an inline policy (2026-10-22) — v2.17 (Phase 183)
- ✓ Staging zone (INFRA-18) — a Route 53 hosted zone answers `staging.openvaa.org`, delegated from Cloudflare (recorded in `infra/envs/staging/dns-mail/DELEGATION.md`); the SES identity is verified with DKIM, SPF and DMARC published — v2.17 (Phase 183)
- ✓ Hosted settings parity guard (SUPA-11) — the hosted Supabase project is imported into its own Terraform root (`prevent_destroy`, settings applied, second plan empty), and a `lint:check` guard fails when the security-relevant keys of `config.toml` and the HCL disagree (seen red once per kind of finding) — v2.17 (Phase 183)
- ✓ Tests never reach a production project (SUPA-09) — the deployed smoke entry (`yarn test:e2e:deployed`) takes its expected ref and project id only from the committed staging tfvars and refuses any other target, a wrong SHA or a set service-role key (each negative control seen red); green against `https://staging.openvaa.org` with a voter walk and a contestant sign-in — v2.17 (Phase 186)
- ✓ Keyless pipeline access to AWS (PIPE-01) — GitHub Actions assumes a read-only plan role and a deploy role through OIDC, with no stored keys; the deploy trust is pinned by `repository_id` and `repository_owner_id` and names the `staging` and `staging-destroy` environments; a token with the wrong subject was seen refused by both roles (run 44088753527) — v2.17 (Phase 187)
- ✓ Terraform checked and planned on pull requests (PIPE-02) — `infra-plan.yml` formats, validates and tests every root and prints the staging plan in the run's step summary (run 44104573552) — v2.17 (Phase 187)
- ✓ Fork pull requests get no credentials (PIPE-03) — the credentialed `plan` and `wrong-subject` jobs show as skipped on a fork PR (run 44124810789); no `pull_request_target` anywhere — v2.17 (Phase 187)
- ✓ Gated, serialised applies (PIPE-04) — every hosted write is in one job behind the `staging` GitHub Environment; `concurrency: staging-aws` with `cancel-in-progress: false`, shared with the destroy workflow — v2.17 (Phase 187)
- ✓ Built once, deployed by digest (PIPE-05) — the image is built and pushed once and the plan takes `-var image_digest`; the running ECS task's digest equals the build's — v2.17 (Phase 187)
- ✓ Fixed deploy order (PIPE-06) — migrations, functions, frontend rollout, then a bounded wait until the service is stable on the applied task definition — v2.17 (Phase 187)
- ✓ Smoke run gates the pipeline (PIPE-07) — the deployed smoke entry of phase 186 is the last stage and a failure ends the run red; `DEV_SEED_ALLOW_REMOTE` appears in no workflow. A red smoke stage is code- and test-guarded but was not observed — v2.17 (Phase 187)
- ✓ Guarded destroy (PIPE-08) — `destroy.yml` runs under its own environment with no secret, refuses unless the Supabase root is unreachable, and applies only a plan whose deletes equal the state's managed resources; seen destroying 40 of 40 (run 44285713407), followed by a redeploy from nothing — v2.17 (Phase 187)
- ✓ Green and red runs recorded (PIPE-09) — green run 44270824581; red run 44088753181 from a deliberately broken build (`failed=build`, nothing hosted written) — v2.17 (Phase 187)
- ✓ Branch-driven deploys (PIPE-10) — a push to `deploy/staging`, a manual dispatch or a `deploy-evidence/**` push deploys staging; the deploy workflow has no `main` trigger (unit-test asserted; a real push to `main` is not observable before merge) — v2.17 (Phase 187)
- ✓ Operator alerts (INFRA-16) — a failed or cancelled deploy publishes to the deployment topic naming the stage; seen firing at build, plan, migrations and stable, with mail arriving; the rollout-rollback rule's firing is phase 185's — v2.17 (Phase 187)
- ✓ Forkable `example` environment (INFRA-19) — the three `example` roots are validated and planned with mock providers on every pull request and no workflow can apply them — v2.17 (Phase 187)
- ✓ Secrets only in the pipeline and in state (SUPA-08) — the `staging` environment holds the Supabase access token, database password and alert address, `staging-destroy` holds none; no plan is uploaded as an artifact; the state bucket is encrypted, versioned and blocks public access — v2.17 (Phase 187)
- ✓ Supabase publishable and secret keys (FUT-02) — the frontend, the three Edge Functions, the storage cleanup trigger (migration 00006), the bootstrap, the Terraform outputs, the task environment, CI and the operator tooling run on the publishable and secret keys; staging's legacy `anon` and `service_role` keys are disabled by Terraform (`legacy_api_keys_enabled = false`) and a legacy key is refused with 401; the frontend refuses a privileged key as its publishable key; full E2E 750/750, CI 13/13, staging serving the closing code — v2.17 (Phase 189.1.2)
- ✓ Preference-order question in `@openvaa/data` (DATA-01) — `PreferenceOrderQuestion` with choices and optional `min`/`max`; with neither set only a complete ranking is valid — v2.19 (Phase 211)
- ✓ Ranking answer validity (DATA-02) — unique choice ids within the bounds, removed choices dropped in order, `[]` unanswered — v2.19 (Phase 211)
- ✓ Ranking answers format as ordered choice labels (DATA-03) — v2.19 (Phase 211)
- ✓ Pairwise ranking encoding in `@openvaa/core` (MATCH-01) — one subdimension per choice pair, shared by `data` and `matching` — v2.19 (Phase 211)
- ✓ Kendall tau / penalty-½ distance (MATCH-02) — unit tests reproduce the research's worked distances and exhaustive properties — v2.19 (Phase 211)
- ✓ A ranking question is one question and one `SubMatch` (MATCH-03) — no change to distance, space or weighting code — v2.19 (Phase 211)
- ✓ All-missing voter answers drop out of matching (MATCH-04) — also fixes the multiple-choice crash — v2.19 (Phase 211)
- ✓ Party ranking imputed by Borda count (MATCH-05) — the partial ranking the scores support, ending before the first tie — v2.19 (Phase 211)
- ✓ `preferenceOrder` question type in the database (DB-01) — choices and bounds validated, pgTAP per refusal — v2.19 (Phase 212)
- ✓ Ranking answers validated in the database (DB-02) — duplicates, unknown ids and out-of-bounds counts refused, migration 00026 — v2.19 (Phase 212)
- ✓ `app-shared`, generated types and bulk import know the type (DB-03) — v2.19 (Phase 212)
- ✓ Shared ranking input (INPUT-01) — tap/Enter to rank, Move up/Move down, mouse, pen and touch drag, never drag-only — v2.19 (Phase 213)
- ✓ Ranking announcements and focus (INPUT-02) — every action announced, focus never on the page body — v2.19 (Phase 213)
- ✓ Remove or Start over (INPUT-03) — remove per row on partial rankings, Start over on complete ones — v2.19 (Phase 213)
- ✓ One `OrderedSelection` class (INPUT-04) — the ordered multiple-choice input runs on it with its tests unchanged — v2.19 (Phase 213)
- ✓ Candidates answer, change and clear rankings (CAND-01) — opinion and info, saved and shown again on return — v2.19 (Phase 214)
- ✓ Open answers on ranking opinion questions (CAND-02) — v2.19 (Phase 214)
- ✓ Voters answer, change, skip and clear rankings (VOTER-01) — clearing deletes the answer — v2.19 (Phase 215)
- ✓ Voters' rankings move their results (VOTER-02) — v2.19 (Phase 215)
- ✓ Ranking info answers on entity pages (VOTER-03) — an ordered list followed by the unranked choices — v2.19 (Phase 215)
- ✓ Ranking comparison table (VOTER-04) — entity left, voter right, captioned, shared ranks named to screen readers — v2.19 (Phase 215)
- ✓ Ranking questions in the demo and base E2E datasets (DEV-01) — v2.19 (Phase 216)
- ✓ E2E specs for both apps' ranking flows (DEV-02) — v2.19 (Phase 216)
- ✓ Docs, skills and matching README describe ranking questions (DEV-03) — including the compressed distance range of a small top-k — v2.19 (Phase 216)
- ✓ Admin component audit and library decision (KIT-01) — every Admin control inventoried with its kit replacement; no external library adopted — v2.21 (Phase 240)
- ✓ Admin kit with unit axe tests (KIT-02) — form field, localized field, error summary, native-`<dialog>` dialog and type-to-confirm dialog, status banner, empty state, sorted and paginated `AdminTable` — v2.21 (Phase 241)
- ✓ Existing Admin pages on the kit (KIT-03), semantic colours only (KIT-04), AdminNav label localised and the factor-analysis link removed (KIT-05), Admin axe E2E in light and dark (KIT-06) — v2.21 (Phases 240, 241)
- ✓ Draft questions and categories (MODEL-01..04) — default published, hidden on every read path, readable by question editors, answers to drafts refused and kept across a return to draft — v2.21 (Phase 242)
- ✓ Question integrity guards (MODEL-05, MODEL-06) — no cross-project category, no bounds tightening past stored answers, answer counts, stale saves refused (OV007) — v2.21 (Phase 243)
- ✓ Category and question management (MANAGE-01..06) — list, filters, answer counts, categories, reorder in one transaction, publish with readiness refusals, delete with stated consequences, navigation and front-page entries — v2.21 (Phase 245)
- ✓ Question editor (EDIT-01..06) — every type, stable choice ids, every locale, read-only external id, answer-aware confirmation, localised refusals, conflict reload, leave guard — v2.21 (Phase 246)
- ✓ Question interchange format (IO-01) and import/export (IO-02..08) — versioned zod format by external id, JSON/CSV/XLSX, preview, merge, draft categories, server re-validation, all-or-nothing commit — v2.21 (Phases 244, 247)
- ✓ Question management end to end (CLOSE-01..04) — `perm-question-drafts`, strings in seven locales, docs and skills, green full run after the last rebase — v2.21 (Phase 248)

### Active

**Active milestone (workstream `voter-production`): v2.20 Voter App — Readiness for Production Release** (started 2026-12-12; see its Current Milestone section above). Requirements in `.planning/workstreams/voter-production/REQUIREMENTS.md`; phases start at 217. Pending todos it takes in: `2026-08-28-header-style-settings-refactor`, `2026-08-28-banner-static-component-arbitrary-header-content`, `2026-08-09-derive-base-shades-from-opacity-instead-of-hardcoded-hex`, `2026-08-26-146-dead-font-weight-utility-classes`, `2026-10-02-voter-statement-weights-and-live-top-results-not-implemented`, `2026-05-10-incorporate-luxembourg-and-danish-vaa-changes`.
**Shipped, merge pending (workstream `admin-content`): v2.21 Admin App — Component Harmonisation & Question Editing** (2026-12-18; see its Last Shipped section above). Carried: native translation review of the new Admin strings (operator-deferred); the kit under v2.20 branding (UAT 6, after v2.20 merges); 246 review WR-06 (split the admin-questions page object). The todo `2026-10-08-admin-ui-first-update-the-most-crucial-admin-features` stays pending for its app-settings, translation-override and contestant-user items.

**Carried from v2.19 (workstream `preference-order`, shipped 2026-12-11):**
- [ ] INPUT-05 remainder — the ranking input's VoiceOver (macOS, iOS) and touch walk, to be automated (`.planning/todos/pending/2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`); the axe and seven-locale halves are met

**Active milestone: v2.16 Contestant App — Registration Modes & Multi-Entity Editing** (started 2026-10-04; see Current Milestone section above). Requirements with REQ-IDs are defined in `.planning/REQUIREMENTS.md`; phases continue from 169 → start at 170. The todo "Generalize candidate app to support parties as first-class registrants" is now in scope.

**Previous milestone, close pending: v2.15** — the paragraph below is left as written until the v2.15 completion run.

**Active milestone: v2.15 Trustworthy Foundations — Guards, Seed Data & CI Coverage** (started 2026-08-12; see Current Milestone section above). Requirements with REQ-IDs are defined in `.planning/REQUIREMENTS.md`; phase mapping in `.planning/ROADMAP.md` (phases continue from 136 → start at 137). v2.14's 58 REQs, v2.13's 15 REQs and v2.11's 22 REQs remain Validated. **v2 deferral:** CAND-STORE-01 (investigate migrating the candidate answer store to a more robust architecture) remains architectural, out of v2.15.

**v2.12 Runes-Native Cleanup — ⊘ SUPERSEDED 2026-06-12 (not shipped).** Reached Phase 102 (spike, decision later superseded) + Phase 103 (1/2 plans, codemod authored but never applied). The handle-idiom approach was overtaken by context-as-class; the Store→State rename + straggler clearance + green gate carried forward into v2.13. Archived: `milestones/v2.12-MILESTONE-AUDIT.md`.

**Pending todos** (carried forward, lower priority — not yet on a milestone roadmap):
- Generalize candidate app to support parties as first-class registrants
- Investigate migrating candidate answer store (architectural)
- `password-reset-code-method` + `register-page-registrationkey-method` (Strapi-era leftovers; both medium priority)
- `configurable-mock-data` (Supabase replacement for `GENERATE_MOCK_DATA_ON_INITIALISE`)
- `adapter-package-loading` (tsconfig-based importable adapter)
- `2026-05-09-rewrite-parent-answer-imputation` (matching-package internal — future matching-focused milestone)
- `rename-admin-writer` (dev-seed internal API hygiene)
- `sql-linting-formatting` (CI hygiene)

### Future
- [ ] Claude Skills: architect, components, LLM (deferred to post-Svelte 5 stabilization)
- [ ] Deno full evaluation and go/no-go report (runtime validated in v2.2, evaluation/report deferred)
- [ ] Admin app migration (frontend Admin App)
- [ ] Merge app_settings and app_customization tables
- [ ] WithAuth interface refactoring
- [ ] TSConfig-based importable adapter loading
- [ ] Automated security and secrets scanning and testing
- [ ] Trusted publishing for npm (OIDC, deferred until after initial manual publish)
- [ ] Changeset bot for PR reminders (deferred from v1.1)
- [ ] SQL linting and formatting tooling
- [ ] Svelte 5 migration cleanup — resolve 19 pre-existing data-loading race E2E failures; retire toStore/fromStore bridges
- [ ] Settings & configuration paradigm reorganization
- [ ] Generalize candidate app to support parties (organizations) as first-class registrants
- [ ] AdminWriter rename (naming cleanup, carried from v2.4)
- [ ] Ranking questions, from v2.19's Future Requirements: per-subdimension weights in `MatchingSpace` (weight the top of a ranking more), long-press drag from the pool on touch and auto-scroll while dragging, an "agree on X of Y pairs" summary in the comparison, a voter filter on a ranking question
- [ ] Question editing, from v2.21's Future Requirements: an audit trail of question and category edits, a translation matrix / translator export, a rolled-back server-side import dry run, ordinal scale presets, a live voter preview of a question, a matching-impact warning on publish, draft questions available to the admin LLM jobs

### Out of Scope

- Mobile native apps — web-first approach
- Package manager migration (pnpm) — high risk, low reward with Turborepo on Yarn 4
- Nx adoption — overkill for 9-package monorepo
- Lerna adoption — legacy tool, Nx wrapper
- semantic-release — poor monorepo support vs explicit-intent Changesets
- Publishing all packages — only core/data/matching/filters are general-purpose
- oxlint migration — Svelte template linting not supported; re-evaluate when Svelte support ships

## Context

The project is a mature monorepo used for real election deployments. As of v2.6:

- **Codebase:** 195 plans + 6 tasks completed across 11 shipped milestones (32 days, 2026-03-01 → 2026-04-28); v2.6 alone added ~5,400 LOC across 146 frontend/test files in 4 days (137 commits).
- **Tech stack:** SvelteKit 2, Svelte 5 (fully runes-idiomatic on every layout, including the post-v2.6 root + candidate-protected pair), Tailwind 4, DaisyUI 5, Paraglide JS, Node 22, Supabase, Postgres, Yarn 4.13, Turborepo 2.8, Changesets
- **Backend:** Supabase with 17-table schema, 269 pgTAP tests, 79 RLS policies, 3 Edge Functions (identity-callback, invite-candidate, send-email); supabase adapter now reverse-fills nomination parent → children id arrays in-memory before returning to the data model
- **Auth:** Provider abstraction layer supporting Signicat (PKCE + client_secret) and Idura (JAR + private_key_jwt) via env config
- **Build system:** Turborepo with content-based caching, tsup for publishable packages, @tailwindcss/vite
- **Testing:** Playwright E2E (post-v2.6 baseline regenerated at HEAD `2c7ad2dea`; PARITY GATE: PASS), Vitest unit tests (60-case `mergeSettings` + filterContext + EntityListWithControls coverage added in v2.6), pgTAP database tests, bank-auth E2E (opt-in); `@openvaa/dev-seed` powers all data via templates (default + e2e + variant overlays)
- **CI:** GitHub Actions with pgTAP, E2E via supabase CLI, skill-drift-check, Turborepo remote caching
- **Publishing:** 4 packages (@openvaa/core, data, matching, filters) ready for npm with ESM output; trusted publishing (OIDC) deferred until after initial manual publish
- **Deno validated:** Runtime works (SvelteKit, auth, E2E), evaluation deferred — research in archived `.planning/milestones/sb-v3.0-ROADMAP.md` and v2.2 records
- **Known issues:** Local imgproxy Docker container crashes intermittently (502 on image upload — fix with `supabase stop && supabase start`, not a code issue); 165 pre-existing intra-package circular deps in `@openvaa/data` / `matching` / `filters` (the `internal.ts` barrel pattern) — explicitly out of v2.6 scope, deferred to a dedicated structural refactor milestone
- **Question types (v2.19):** a preference-order (ranking) question type is supported end to end — data model, matching by pairwise subdimensions, database validation, one shared accessible ranking input, both apps and the comparison display. The full E2E suite is 1027 tests (`v2.19-debt-full`).

## Constraints

- **Tech stack**: SvelteKit 2, Svelte 5, Tailwind 4, DaisyUI 5, Paraglide JS, Node 22, Supabase, Postgres, Yarn 4.13, Turborepo 2.8
- **Publishing**: @openvaa/core, data, matching, filters publishable to npm
- **Testing**: Playwright 1.58.2 for E2E, Vitest for unit tests, pgTAP for Supabase database
- **Backward compatibility**: Framework is used by external deployers — changes must not break deployment patterns
- **Strapi removed**: Backend is Supabase-only as of v2.0

## Milestones

Each major initiative is a separate milestone, executed in order:

1. ~~**E2E Testing Framework**~~ — Shipped v1.0 (2026-03-12)
2. ~~**Monorepo Refresh**~~ — Shipped v1.1 (2026-03-15)
3. ~~**Svelte 5 Migration (Infrastructure)**~~ — Shipped v1.2 (2026-03-18)
4. ~~**Svelte 5 Migration (Content — Voter App)**~~ — Shipped v1.3 (2026-03-20)
5. ~~**Svelte 5 Migration (Content — Candidate App)**~~ — Shipped v1.4 (2026-03-22)
6. ~~**Branch Integration**~~ — Shipped v2.0 (2026-03-22)
7. ~~**E2E Test Stabilization**~~ — Shipped v2.1 (2026-03-26)
8. ~~**Deno Feasibility Study**~~ — Paused v2.2 (2026-03-27, feasibility validated, evaluation deferred)
9. ~~**Idura FTN Auth**~~ — Shipped v2.3 (2026-03-27)
10. ~~**Full Svelte 5 Rewrite**~~ — Shipped v2.4 (2026-03-28)
11. ~~**Dev Data Seeding Toolkit**~~ — Shipped v2.5 (2026-04-24)
12. ~~**Svelte 5 Migration Cleanup**~~ — Shipped v2.6 (2026-04-28). Runes migration for root + candidate-protected layouts; protected-layout hydration bug fixed via `$derived.by` discriminated-union pattern; `EntityListControls` infinite-loop resolved via `$state` version-counter bridge; voter-app question/results surfaces fully reactive; `PopupRenderer` removed; e2e template ships `app_settings.fixed[]`
13. ~~**Svelte 5 Polish + Supabase-Adapter Loose Ends**~~ — Shipped v2.7 (2026-05-08). 4 phases (65-68), 9 plans, 28 tasks. SVELTE5 audit sweeps (92 `bind:*` annotations, `{#key}` justifications, context-destructuring rule); ADAPTER-01 type cleanup (zero `as unknown as` casts, `InternalFlatNomination` intermediate); SEED-01 default-seed alliances exercising the v2.6 P64 reverse-fill (PASS-WITH-CONCERNS — alliance card render deferred); DEVTOOLS trio (autoreload via Turborepo `--watch` + Vite HMR + `vite-plugin-restart` + `concurrently`-composed `yarn dev`; ESLint gains `unused-imports` + `$lib`-preference; Deno IDE scope corrected to doubled `apps/supabase/supabase/functions`). 95 pre-existing frontend lint errors deferred per user-approved Option C
14. ~~**Alliance Card + Frontend Hygiene Sweep**~~ — Shipped v2.8 (2026-05-10). 4 phases (69-72), 13 plans, ~37 tasks across 3 days. Phase 69 ALLIANCE-01 (alliance card Lane A — EntityCard subentities widening + cardContents `'organizations'` token + drawer info+orgs tabs); Phase 70 WARN-01 + BIND-01 (Svelte 5 / SSR / a11y warning sweep — 9 Cat A + 1 Cat B + 1 Cat C sites cleared; 92 `bind:*` rationale comments stripped; svelte-check 0 warnings); Phase 71 TYPING-01 (95 pre-existing ESLint errors resolved via real types or `unknown` + runtime narrow + D-04 `// reason:` anchors; frontend lint baseline 0 errors / 98 warnings); Phase 72 SHARED-01/02 + LINT-01 (`@openvaa/app-shared` canonical-paradigm normalisation + `mergeSettings` shim retire + `supabase:lint` → `supabase:lint:sql` disambiguation). Bundled parity gate PASS.
15. **E2E Coverage + Suite Determinism** (v2.9 — current) — Determinism baseline (clear `test.skip(true, …)` + resolve 19 data-loading race failures + sweep 98 `playwright/*` warnings); high-leverage coverage (translation surface, browse-without-match, election/constituency matrix, voter answer in entity details, skip/delete/back, locale switching); question-rendering specs (Boolean + categorical); profile + a11y (validation rejection paths + reload-persistence + `@axe-core/playwright` WCAG 2.1 AA smoke); `appSettings`/`appCustomization` toggle matrix; cleanup hygiene phase (`dev:* → db:*` rename + voter-not-located redirect + post-71 carry-forward trio + `tighten-i18n-wrapper`). Anchored on `.planning/notes/2026-05-10-v2.9-e2e-coverage-inventory.md`.
16. **Sharable URLs + Multi-tenant** (v2.10 candidate) — Shorter IDs / multi-election URL schema (`results-url-refactor-followups`) + per-instance project scoping in frontend data provider (`frontend-project-id-scoping`). Pair as one milestone — multi-tenant prep wants typing cleanup landing first (now done in v2.8 P71).
17. **Luxembourg + Danish VAA Reconciliation** (future) — Inventory deltas between downstream forks and upstream OpenVAA, classify each delta, and merge or reject explicitly. Source: `.planning/todos/pending/2026-05-10-incorporate-luxembourg-and-danish-vaa-changes.md`.
18. **Claude Skills (remaining)** — Architect, components, LLM skills
19. **Admin App Migration** — Move admin functions from Strapi plugin to frontend Admin App
20. **Security Scanning** — Automated security, secrets scanning, and testing
21. **Settings & Configuration Reorg** — Rationalize the split between StaticSettings, DynamicSettings, env vars, and the `app_settings` / `app_customization` tables; unify the customization paradigm across voter, candidate, and admin apps
22. **Parties in Candidate App** — Generalize the candidate-app preregistration and profile flows so party organizations (not just individual candidates) can onboard, manage members, and maintain their public-facing data

## Key Decisions

| Decision                          | Rationale                                                                    | Outcome     |
| --------------------------------- | ---------------------------------------------------------------------------- | ----------- |
| Separate milestones per H2        | Each initiative is independent enough to plan and complete separately         | ✓ Good      |
| E2E first                         | Need test coverage before making breaking changes in migrations              | ✓ Good      |
| Playwright-driven data management | Direct API calls to Admin Tools (not UI automation)                          | ✓ Good      |
| Test IDs over text selectors      | More resilient to content/i18n changes, 53+ testIds across voter/candidate   | ✓ Good      |
| User stories as test basis        | Mine existing tests and docs for comprehensive coverage                      | ✓ Good      |
| Infrastructure before coverage    | Phase 1 foundations before any spec files written                            | ✓ Good      |
| Base+overlay dataset composition  | Shared default dataset with variant overlays for multi-config testing        | ✓ Good      |
| Env-gated visual/perf tests       | PLAYWRIGHT_VISUAL and PLAYWRIGHT_PERF flags to exclude from default runs     | ✓ Good      |
| Turborepo over alternatives       | Layers on Yarn 4 without replacement; Deno impact evaluated and acceptable   | ✓ Good      |
| apps/ + packages/ restructure     | Industry convention, cleaner boundaries, required for Turborepo conventions  | ✓ Good      |
| Changesets over semantic-release   | Explicit intent vs commit-message parsing; better monorepo support           | ✓ Good      |
| tsup for publishable packages     | Replaces tsc + tsc-esm-fix; clean ESM+CJS output, simpler config            | ✓ Good      |
| Independent versioning            | Each package versions independently via Changesets (not fixed/locked)        | ✓ Good      |
| Defer changeset-bot               | User chose to skip; can install later via GitHub App                         | — Pending   |
| Defer trusted publishing          | Requires initial manual npm publish before OIDC can be configured            | — Pending   |
| Yarn catalogs for deps            | Single source of truth for shared dependency versions across workspaces      | ✓ Good      |

| Fresh Svelte 5 scaffold in-place  | Clean install over in-place upgrade — leverage recommended Svelte 5 infra    | ✓ Good      |
| Svelte 5 infra before content     | Validate scaffold + deps before migrating components and routes              | ✓ Good      |
| Paraglide JS over sveltekit-i18n  | Compile-time type safety, active maintenance, runtime override wrapper for backend translations | ✓ Good |
| DaisyUI 5 via @plugin directive   | CSS-first config, auto-registered colors, eliminated manual @theme color block | ✓ Good     |
| Node 22 monorepo-wide             | Consistent engine across CI, Docker, dev; aligns with LTS schedule           | ✓ Good      |
| Defer oxlint migration            | Svelte template linting not supported — dealbreaker for monorepo with .svelte files | ✓ Good |
| Yarn catalog expansion (30 entries) | Single source of truth for shared deps across workspaces                    | ✓ Good      |
| Voter app first for content migration | Scope v1.3 to voter app + shared components; candidate app deferred to v1.4 | ✓ Good      |
| Zero legacy patterns bar             | No `$:`, `on:event`, `<slot>` — fully idiomatic Svelte 5 after migration    | ✓ Good      |
| All E2E tests as regression gate      | Migration isn't done until voter-app E2E suite passes (26 tests)            | ✓ Good      |

| Leaf components migrated first    | 98 leaf files before containers — validates runes patterns at scale          | ✓ Good      |
| bind:this for exported functions  | `bind:functionName` incompatible with runes mode — use `bind:this` refs      | ✓ Good      |
| HTMLAttributes for Select restProps | `SvelteHTMLElements['select']` too narrow when spread onto div/input        | ✓ Good      |
| $derived.by() for multi-branch logic | Complex nextAction/submitRouting computations in candidate routes           | ✓ Good      |
| $state() for bind: variables      | Variables used with bind: in runes mode require $state() for reactivity     | ✓ Good      |
| API-based ToU workaround in E2E   | Vite dev-mode streaming bug blocks client-side ToU acceptance; use admin API | ✓ Good      |
| Cookie domain transfer in E2E     | SvelteKit use:enhance redirects to localhost; Playwright uses 127.0.0.1     | ✓ Good      |
| Auth cookie caching in E2E        | Strapi rate limiter (~7/min) exhausted by serial test logins                | ✓ Good      |

| JSONB answer storage over relational | 2-10x faster reads at all scales; simpler schema; concurrent writes adequate | ✓ Good (sb-v2.0) |
| JSONB localization with get_localized() | 3-tier fallback (requested→default→first key); avoids translation table joins | ✓ Good (sb-v2.0) |
| Custom Access Token Hook for JWT roles | Roles injected at auth time; no per-query role lookups | ✓ Good (sb-v2.0) |
| 79 per-operation RLS policies | Granular control; pgTAP-testable; clear security boundaries | ✓ Good (sb-v2.0) |
| Remove question_templates table | Admin tooling will handle templates at project creation; avoids runtime merge complexity | ✓ Good (sb-v2.0) |
| external_id for bulk import/export | Enables idempotent data sync without exposing internal UUIDs | ✓ Good (sb-v2.0) |
| Edge Functions for auth flows | Candidate invite + Signicat bank auth run server-side in Deno | ✓ Good (sb-v2.0) |
| Inline skills over subagent skills | Domain knowledge loaded in context, not forked; lower latency, better for reference | ✓ Good (sb-v5.0) |
| Defer architect/components/LLM skills | Frontend architecture will change with Svelte 5; skills would be immediately outdated | ✓ Good (sb-v5.0) |
| Skill drift CI check | Automated detection of stale skills when source targets change | — Pending (sb-v5.0) |
| Supabase adapter mixin pattern | Shared typed client across DataProvider/DataWriter/AdminWriter; init({ fetch }) for SSR | ✓ Good (sb-v3.0) |
| Cookie-based sessions over JWT tokens | Supabase PKCE flow with httpOnly cookies; no client-side token management | ✓ Good (sb-v3.0) |
| Keep jose and qs packages | Verified used outside Strapi adapter (identity provider, route utils) | ✓ Good (sb-v3.0) |
| Docker Compose as production test tool | Rewritten from 4-service dev stack to single-service frontend build verifier | ✓ Good (sb-v3.0) |
| Single layoutState enum over separate $state vars | Svelte 5 hydration bug: multiple $state writes in .then() from $effect don't trigger re-renders | ✓ Good (v2.1) |
| PopupRenderer runes-mode wrapper | Svelte 5 legacy-mode root layout can't detect store changes from async callbacks | ✓ Good (v2.1) |
| Invite flow redirects to login page | Session from verifyOtp doesn't reliably persist through client-side navigation | ✓ Good (v2.1) |
| Session-based password reset (no code param) | Auth callback verifyOtp establishes session; code param was Strapi-era legacy | ✓ Good (v2.1) |
| Deno as runtime only (not toolchain replacement) | Yarn 4 workspaces, Turborepo, ESLint unsupported on Deno; adapter-node works | ✓ Good (v2.2) |
| Pause v2.2 after feasibility validation | No forcing function (CI/production) to maintain Deno configs; avoid drift | ✓ Good (v2.2) |
| Roll back Deno code, preserve research | Code changes would rot without enforcement; research artifacts have lasting value | ✓ Good (v2.2) |
| --unstable-bare-node-builtins for Paraglide JS | async_hooks import without node: prefix; Deno plans to stabilize this flag | — Pending (v2.2) |
| Provider abstraction over direct replacement | IdentityProvider interface lets deployments switch providers via env var | ✓ Good (v2.3) |
| Configurable claim mapping (identityMatchProp) | Provider-agnostic identity matching — no code changes needed for new providers | ✓ Good (v2.3) |
| /api/oidc/* route grouping | Callback, token, authorize all under /api/oidc/ — clean API boundary | ✓ Good (v2.3) |
| Rename signicat-callback → identity-callback | Single provider-agnostic Edge Function vs parallel functions | ✓ Good (v2.3) |
| No existing user migration on provider switch | Clean break — simpler than dual-lookup, no code maintaining legacy paths | ✓ Good (v2.3) |
| Unit tests only for OIDC flow (no mock server) | jose generates synthetic tokens; real provider testing is manual | ✓ Good (v2.3) |

| D-24 admin-client split (base in @openvaa/dev-seed, subclass shell in tests/) | Dev-seed owns bulk data + storage write surface; tests/ owns auth/email helpers that pull Playwright types | ✓ Good (v2.5) |
| Latent-factor answer model with 6 swappable sub-steps | Each sub-step (dimensions, centroids, spread, positions, loadings, projection) is a standalone hook — consumers replace one step without forking the pipeline | ✓ Good (v2.5) |
| Audit-driven e2e template (not mechanical JSON port) | 58-E2E-AUDIT.md catalogued every runtime external_id ref in specs; template ships only audit-proven rows, no dead fixture content | ✓ Good (v2.5) |
| Deterministic baseline capture with --workers=1 | Serializes Playwright execution so the 10 data-race flakes don't destabilize the parity comparison | ✓ Good (v2.5) |
| Parity delta rule (not identity rule) | Pass-set locked, cascade-set may flip to pass, data-race pool may shift within itself but may not grow — accommodates pre-existing flakiness | ✓ Good (v2.5) |
| Fix-forward over rollback on parity FAIL | Debug the actual failure rather than reverting the swap; preserves forward progress when regressions are small and fixable | ✓ Good (v2.5) |
| Relaxed teardown assertion for dual-teardown setups | `toBeGreaterThanOrEqual(0)` matches pre-swap idempotent behavior; prefix-mismatch regressions surface elsewhere | ✓ Good (v2.5) |
| Zero-new-tool dep-graph verification | Use `yarn build` (Turborepo cycle detection) as primary dep-check + npx madge as supplement — no new repo dependency | ✓ Good (v2.5) |

| `$derived.by` discriminated-union for loader-data validity | Avoids intermediate `$state` flags that introduce microtask races during SSR hydration (root + protected layouts) | ✓ Good (v2.6) |
| Dedicated `$effect` for batched store mutations beside `$derived` validity | Replaces `$effect + Promise.all().then() + await tick()` pattern that left layouts stuck at `<Loading />` post-hydration | ✓ Good (v2.6) |
| `get(store)` + `untrack(...)` for store mutation inside `$effect` | New runes-mode pitfall: `$storeName.update()` inside `$effect` triggers `effect_update_depth_exceeded` (auto-subscription + version++ `$state` cycle); same for fromStore-bridged mutations | ✓ Good (v2.6) |
| SSR guards in client-only utilities | `typeof window`/`typeof navigator` checks in any util called from a component that might render server-side after reactivity-timing changes (e.g., `getEmailUrl`) | ✓ Good (v2.6) |
| `filterContext` Symbol-keyed module + `$state` version counter | Bridges imperative `FilterGroup.onChange` to `$derived` consumers without re-introducing the circular `$effect` chain; scoped per `(electionId, entityTypePlural)` tuple for cross-tab isolation | ✓ Good (v2.6) |
| 4-segment optional-param `/results` route + typed param matchers | Single shape covers all four valid URL variants (list-only, list-with-plural-tab, list+matching-drawer, list+cross-type-drawer); coupling-guard `+page.ts` 307-redirects malformed singular-without-id URLs | ✓ Good (v2.6) |
| Drawer-first paint via DOM source order + `content-visibility: auto` | Cold deeplinks to entity detail render the drawer before the list body, improving perceived performance without a separate route component | ✓ Good (v2.6) |
| Content-equality (`sameRefs`) before `$state` reassignment | Breaks reactivity cascades through `selectedElections` / `selectedConstituencies` / `appSettingsValue` when SvelteKit `parseParams(page)` returns fresh arrays per call but content is unchanged | ✓ Good (v2.6) |
| `noScroll: true` on drawer-close `goto()` | Round-trip drawer open/close preserves scroll position — Svelte 4 stores absorbed no-op writes via `safe_not_equal`; raw `$state =` doesn't, so cascades had to be cut explicitly | ✓ Good (v2.6) |
| Adapter-side reverse-fill of nomination parent → children id arrays | DB stores `parent_nomination_id` (flat); `OrganizationNomination` constructor only auto-populates `candidateNominationIds` from inline nested data, so adapter must derive children before returning | ✓ Good (v2.6) |
| `expect.poll(...).toBeGreaterThan(0)` over `test.skip(true)` | Replaces 6 silent skips with race-tolerant locator hard assertions; surfaces upstream defects (missing parent_nomination chains, missing `parentNominationType`) instead of masking them | ✓ Good (v2.6) |
| Phase 62-bis (Phase 64) pattern over rollback | When a milestone-anchor parity gate FAILs but the regressions are orthogonal, scope a sibling phase to absorb the deferred work rather than blocking close — preserves forward progress while keeping the gate honest | ✓ Good (v2.6) |
| Push-based `$state + $effect` mirror over pull-chain `$derived.by` helper-store | Reactivity propagates through context getters — pull-chain helper-store derived through destructured context capture broke reactive tracking across child-layout consumer boundaries | ✓ Good (v2.6) |
| Hoist `mergeSettings` from frontend `utils/merge.ts` to `@openvaa/app-shared` | Single source of truth — both `@openvaa/dev-seed` (e2e template overlays) and frontend share the same deep-merge contract; vitest 6-case coverage in package | ✓ Good (v2.6) |
| Densify default seed mid-milestone when smoke surfaces dead UI | Parties tab + categorical filter axes need ≥2 parties × ≥3 candidates per axis to be realistically exercisable in dev; densified to 5 constituencies × 8 parties × 327 candidates | ✓ Good (v2.6) |

| Skip-fallback protocol for unfixable-in-budget deterministic tests | Per-cell 1h cap + `test.skip(true, rationale)` + v2.11 todo preserves the coverage signal without blocking the all-green ship | ✓ Good (v2.10) |
| Mega-journey specs + role-based function-fixtures | Consolidate many small specs into one serial journey per app + a function-fixture library; cuts setup duplication and cascade surface | ✓ Good (v2.10) |
| `tech_debt` verdict maps to shippable (PASSED-WITH-DEFERRAL) | Operator-accepted, documented deferrals don't block milestone close when the suite is green and no requirement is unsatisfied | ✓ Good (v2.10) |
| `db:*` DB-only vs `dev:*` full-stack script split | Harmonised at v2.10 close — db scripts touch only Supabase, dev scripts drive the full stack; `supabase:*` + deprecated `dev:*` aliases removed | ✓ Good (v2.10) |

| Spikes-are-the-research (skip research phase) | 16 browser-verified spikes in the `spike-findings` skill provided proven patterns + non-negotiable requirements up front — the rune migration was mechanical, not exploratory | ✓ Good (v2.11) |
| appSettings/appCustomization merge at `$state` init (not `$effect`) | `$effect` doesn't run on the server — merging in `$effect` skipped the DB override on SSR; init-time merge closes the real SSR gap | ✓ Good (v2.11) |
| `localStorageState`/`sessionStorageState` clean names (no `rune`/`-native` prefix) | No migration-era prefixes lingering in shipped code; no persistence-format migration shim — stale old-format payloads are ignored/overwritten | ✓ Good (v2.11) |
| `getRoute` as `$derived.by` reading `page.params`/`route`/`url` as separate fields | Reading `page` as a single value inside a tracking scope hits the `toStore` short-circuit trap; per-field reads + removing the custom `afterNavigate` republish workaround fixed it | ✓ Good (v2.11) |
| One atomic ~278-site consumer codemod commit | Idempotent dry-run-by-default codemod rewrote all `$store.X` + `$getRoute(opts)` sites at once with no red build at any commit boundary | ✓ Good (v2.11) |
| Destructure-trap preserved (not "fixed") per the CLAUDE.md rule | The reactive-accessor destructure hazard reproduces identically under runes; consumers must read `ctx.X`, never destructure — codified, not papered over | ✓ Good (v2.11) |
| View Transitions = swap animation, NOT remount | SvelteKit already reuses `+page.svelte` across param-only nav (spike 013); the "redraw on Q→Q" fix is the `startViewTransition` cross-fade + `{#key question.type}`, not a structural remount | ✓ Good (v2.11) |
| Route announcer speaks the localized page title via `routeTitle` signal | SPA `<title>` mutation is unreliable on NVDA/JAWS; a dedicated `aria-live` region fed the already-localized per-route title avoids leaking the opaque DB `questionId` slug | ✓ Good (v2.11) |
| Defer all live E2E gates to the terminal Phase 101 | Kept Waves 1-3 fast (unit + grep gates only); but concentrated regression discovery at the end — 7 rune-migration regressions surfaced only at the gate. Revisit per-phase live gates for future migration milestones | ⚠️ Revisit (v2.11) |

| Context-as-class over the v2.12 handle-idiom | A Svelte 5 `class` with `$state`/`$derived` fields subsumes the get/set-accessor + plain-getter handle idiom AND collapses the spike-017 `{ current, instance }` split; locked 2026-06-12 (spikes 017–023), superseding v2.12 mid-flight | ✓ Good (v2.13) |
| Explicit getter forwarding, never `{ ...ctx }` spread | Spreading a class instance copies only own-enumerable props and silently drops prototype getters / `$state` accessors — orchestrators (appContext/voter/candidate/admin) compose sub-contexts via explicit getter forwarding | ✓ Good (v2.13) |
| Initial values from synchronous field initializers / `$derived`, never `$effect` | `$effect` never runs during SSR and throws `effect_orphan` at factory/constructor scope — preserves the v2.11 SSR-correct appSettings merge under the class move | ✓ Good (v2.13) |
| Destructure trap survives the class move (preserved, not retired) | Flattening to public reactive fields RAISES trap exposure; the CLAUDE.md Context Destructuring Rule stays in force + the spike-009 audit pass is mandatory in the flatten phase | ✓ Good (v2.13) |
| Read `ctx.dataRoot.<prop>` directly, never via a `$derived` alias | An identity-stable `#version`-bridge accessor (dataRoot) returns a referentially-identical object on version bump, so Svelte 5 skips downstream notification — an intermediate `$derived(ctx.dataRoot)` alias goes stale on cold/direct-URL entry (debug `dataroot-stale-direct-nav` + Spike 024); only dataRoot-shaped accessors are affected, not ref-replaced/scalar/array ones | ✓ Good (v2.13) |
| 3× determinism gate needs a clean DB + fresh server per run | Leftover `default`-template rows stall `voter-journey` at constituency selection; cumulative dev-server pressure surfaces the `elections-continue-stall` deep in long runs — both are environmental, not code regressions (recorded in the 116 anchor) | ✓ Good (v2.13) |
| One grants matrix, one authority predicate | `public.grants` keyed `user_id × scope × target_type × target_id × role` with a 23-member `grant_permission` enum and two role levels; all 102 policies ask `user_can(scope, uuid, permission)` instead of each re-deriving the rule. A policy that re-derives is caught by lint check 9001, which partitions by what a predicate *reaches* rather than by string match | ✓ Good (v2.15, Phase 162) |
| Authority read from the token, never from the table (D-06) | `user_can` reads the signed `grants` claim, so a decision costs no extra query — at the accepted price that a revoked grant keeps authorising until the token expires | ✓ Good (v2.15, Phase 162) |
| The `user_can` per-row cost is paid deliberately | The converted authority mechanism leaves authenticated entity-reads at 4.47× the pre-phase denominator; the anon half closes at 0.99×. D-35's composition-flattening was tried, measured and reverted (D-36) — no arrangement of the composition removes the residue, because the residue *is* `user_can`. Phase 162.1 reordered the quals to variant B and accepted the remainder | ✓ Good (v2.15, Phases 162 + 162.1) |
| Results navigation never reruns the `(located)` load; overlays get no document View Transition | One tracked `url.pathname` read defeated the load's `untrack` and remounted the whole results subtree on every tab/drawer navigation; routes reshaped to one innermost page node under two layouts, drawers hoisted to one app-wide `DrawerHost`, names stripped from any VT under an open modal. Both invariants stated in CLAUDE.md and guarded (`layout.tracking.test.ts`, `viewTransition.ts`) | ✓ Good (v2.15, Phase 165.1) |

| v2.17: Terraform applied by hand, the agent holds no credential | Every apply, import and credentialed call is an operator checkpoint through an IAM Identity Center permission set (183-R1); hand-applied roots keep state under `hand/`, the pipeline root under `pipeline/`. Keeps credentials off the agent and out of the planning record | ✓ Good (v2.17, Phase 183) |
| v2.17: Terraform is the only writer of hosted Supabase settings | `supabase_settings` fed from one tracked `hosted-settings.json` (D-15); `supabase config push` is used nowhere and the parity guard refuses it; the provider is pinned `= 1.11.0`. One writer means a second plan shows drift instead of two tools overwriting each other | ✓ Good (v2.17, Phase 183) |
| v2.17: The hosted project is created by hand and imported | The persistent project (`openvaa-staging`, eu-north-1) is never created by Terraform: an `import` block and `prevent_destroy` bind it, and every step is rehearsed on a throwaway project first. Both auth hooks are on before their functions exist, so the migrations are pushed before anyone signs in | — Pending (phase 184 push) |
| v2.17: INFRA-15 accepted on the console alert | The budget mail was not received (the address was unconfirmed); the operator ruled accept-console-alert rather than hold the phase on mail delivery | ⚠️ Revisit (mail delivery not observed) |
| v2.17: Plan-role limits deferred to phase 184 | Review WR-01 option (a) keeps `ReadOnlyAccess` with explicit denies; WR-04 keeps A-08 (a PR job can hold or delete the pipeline lock); numeric GitHub id claims, a workflow pin and the Environment branch policy wait until the PR and deploy workflows exist | ⚠️ Revisit (phase 184) |
| v2.17: Plan-role limits settled in phase 187 | The deploy and plan trusts are pinned by `repository_id` and `repository_owner_id`; the plan role holds no lock permission (pull-request plans run `-lock=false`), so a PR job can no longer hold or delete the pipeline lock; the Environments' branch rules admit only `deploy/staging` and `deploy-evidence/*` | ✓ Good (v2.17, Phase 187) |
| v2.17: Two GitHub Environments, the destroy one without secrets | The deploy role trusts `staging` (holds the Supabase secrets) and `staging-destroy` (holds none), so the destroy path cannot reach the Supabase root; the destroy guard passes only a plan of managed deletes under `module.frontend` equal in number to the state's resources | ✓ Good (v2.17, Phase 187; the verifier's override of "one GitHub Environment" awaits the operator) |
| v2.17: One `staging` approval per deploy (WR-06) | The single approval is given before the plan and the pending migrations are in view; the reviewer reads the commit's migrations diff first. Recorded under Accepted risks in `infra/README.md` | ⚠️ Revisit (accepted risk) |
| v2.17: No expression inside a workflow `run:` script | A shared workflow guard rejects every `${{ }}` in `run:` (secrets, event text and step outputs alike); values reach scripts through `env`. Pipeline steps capture each read status as `name=0` then `cmd \|\| name=$?`, so `bash -e` cannot hide the lines that explain a failure | ✓ Good (v2.17, Phase 187) |
| v2.17: Hosted CI evidence through dedicated branches | Deploys are observed on `deploy-evidence/**` pushes and full CI on `ci-evidence/**` pushes, never on `main`; the deploy workflow has no `main` trigger | ✓ Good (v2.17, Phase 187) |
| v2.17: Staging's legacy API keys disabled through Terraform | The Supabase module's `legacy_api_keys_enabled` is set only in the staging root's tfvars and applied in a sitting behind a one-change plan gate, with a rehearsed `--rollback`; the deployment never depends on the legacy keys again | ✓ Good (Phase 189.1.2) |
| v2.17: Unattended operator sittings from a secrets file | Sitting scripts take `--secrets-file` (mode 600, outside the tree), answer yes to write confirmations and stop at any mismatched gate; the operator authorized Claude to run them and to approve the staging review on 2026-11-29 | — Pending (Phase 189.1.2) |
| v2.17: Terraform 1.17.2 | Every root and module requires `~> 1.17`; state written by 1.17 is not readable by 1.16 | ✓ Good (Phase 189.1.2) |
| v2.19: Rankings match by pairwise subdimensions | One subdimension per choice pair through a `@openvaa/core` helper gives the normalised Kendall tau (complete) and penalty-½ (partial) distances with no change to the matching package's distance, space, weights or `SubMatch` (`research/MATCHING.md`) | ✓ Good (v2.19, Phase 211) |
| v2.19: Ranking type is both opinion and info, partial by `min`/`max` | Operator, 2026-12-09: complete when neither bound is set; "Start over" only where a complete ranking is required | ✓ Good (v2.19) |
| v2.19: Party ranking is the partial order its Borda scores support | Operator ruling on review WR-01, 2026-12-10: the imputed ranking ends before the first tie and never breaks ties by choice order | ✓ Good (v2.19, Phase 211) |
| v2.19: Move buttons as the accessible baseline, pointer drag as enhancement | Spikes 041-044: per-row Move up/Move down beat grab mode; pointer-events drag works on mouse and touch where native HTML5 drag and drop does not; one `OrderedSelection` shared with the ordered multiple-choice input | ✓ Good (v2.19, Phase 213) |
| v2.19: INPUT-05's VoiceOver/touch walk deferred to automation | Operator ruling 2026-12-11: Phase 216 closed with the axe and locale halves met; the walk becomes a follow-up that automates it, INPUT-05 left partial | — Pending (todo `2026-12-11-automate-the-ranking-question-voiceover-and-touch-walk.md`) |
| v2.21: Drafts on both questions and categories | Operator D1, 2026-12-12: a question is public only when neither it nor its category is a draft; RLS and `get_questions` enforce it through SECURITY DEFINER helpers; the checklist's "no per-row publication column" line amended | ✓ Good (v2.21, Phase 242) |
| v2.21: No external component library for the Admin kit | Operator D4 decided by the Phase 240 audit on measured CSS and voter-bundle evidence: native HTML + DaisyUI, native `<dialog>` | ✓ Good (v2.21, Phases 240-241) |
| v2.21: Import preview built in the browser, no server dry run | Operator D7: parse + zod in the browser, re-validated and re-planned on the server against stored rows, one all-or-nothing `admin_import_questions` commit | ✓ Good (v2.21, Phase 247) |
| v2.21: CSV choice structure in one JSON cell, per-choice label columns by default | Operator D5 amended by D-18 (2026-12-15): dotted-path columns and a Columns setting; XLSX in the same layout, lazy-loaded, never npm `xlsx` | ✓ Good (v2.21, Phase 247) |
| v2.21: app-shared built as separate modules | D-14: every non-test module a tsup entry with splitting and `sideEffects: false`, so admin-only code leaves the voter closure | ✓ Good (v2.21, Phase 246) |
| v2.21: Save question again after a conflict replaces | Operator D-16 on review CR-01, 2026-12-15 | ✓ Good (v2.21, Phase 246) |
| v2.21: Native translation review does not block the close | Operator, 2026-12-17: UAT 1 and 2 deferred | — Pending (review owed) |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state
5. For the deployment workstream, read the hosted Supabase Security Advisor on staging by hand (the Management API's `GET /v1/projects/{ref}/advisors/security`, or the dashboard's Advisors page) and fix each ERROR and WARN or accept it with a written reason: no gate reads it (phase 190.1 decision A2, phase 190.1.1 decision A9)

---

_Last updated: 2026-11-29 after Phase 189.1.2 (Supabase publishable and secret keys; workstream `deployment`, milestone v2.17) — FUT-02 moved to Validated, three v2.17 Key Decisions added. 19 plans plus 6 review fixes, verified 5/5, security `threats_open: 0`, validation Nyquist-compliant, full E2E 750/750, CI 13/13. Only additions; the v2.16 sections are untouched._

_Last updated: 2026-11-18 after Phase 187 (Deploy Pipeline; workstream `deployment`, milestone v2.17) — PIPE-01 to PIPE-10, INFRA-16, INFRA-19 and SUPA-08 moved to Validated, five v2.17 Key Decisions added. 31 plans, verified 12/12 with no override written (the two-environment reading awaits the operator). Only additions; the v2.16 sections are untouched._

_Last updated: 2026-11-15 after Phase 186 (Deployed Smoke Entry; workstream `deployment`, milestone v2.17) — SUPA-09 moved to Validated. Verified 48/48 with one override (HTML reporter removed by review fix CR-01), UAT 4/4, security `threats_open: 0`. Only additions; the v2.16 sections are untouched._

_Last updated: 2026-10-26 after Phase 183 (Terraform Foundation and Supabase as Code; workstream `deployment`, milestone v2.17) — INFRA-15 (operator override), INFRA-17, INFRA-18 and SUPA-11 moved to Validated, five v2.17 Key Decisions added. Verified 9/9, security `threats_open: 0`. Only additions; the v2.16 sections are untouched._

_Last updated: 2026-10-05 — v2.16 section corrected to the operator's choices in `.planning/v2.16-DISCUSSION-POINTS.md` (decision X3 (a))._

_Last updated: 2026-09-24 after verifying and closing Phase 165.1 (Results Navigation Redraw; RNAV-01..06, a v2.15 addendum) — 9 plans incl. 165.1-05.1, verified 6/6, UAT 11/11, `165.1-VALIDATION.md` validated (Nyquist-compliant, 14/14 rows covered), `165.1-SECURITY.md` verified (16/16 threats closed, `threats_open: 0`), full E2E 171/0/0/0/0. Accepted residue recorded in RNAV bounds (≈235–256 ms VT pointer interception, `title()` throw outside the host boundary, never-taken VT skip path). **Milestone v2.15 is 100% complete — 30/30 phases, 279/279 plans — ready for `/gsd-complete-milestone`.** Prior: 2026-09-20 after verifying and closing Phase 162 (Permissions & Auth Model Refactor; PRESHIP-02) — 21 plans across 7 waves plus two gap-closure plans; UAT 1/1 (the WR-04 app-entry routing decision ruled by the operator: current routing stands, no code change); `162-VALIDATION.md` reconstructed (validated-partial — 17 plans automated, 4 behaviours manual-only by disposition); `162-SECURITY.md` written (SECURED, `threats_open: 0`, 249/250 threats closed, all 49 criticals and 114 highs verified against source, one medium documentation-tombstone left open); `162-VERIFICATION.md` re-derived at HEAD and upgraded `human_needed` → `passed`, 7/7. **Milestone v2.15 is 100% complete — 29/29 phases, 270/270 plans — and ready for `/gsd-complete-milestone`.** PRESHIP-02 stays deliberately unticked in REQUIREMENTS.md: that tick is the operator's. Prior: 2026-09-19 after completing Phase 162.1 (Permissions Follow-Up — Read-Cost Investigation & Closed-Project Voter Coverage; PERMFU-01..10) — 8 plans in one strict chain, verified 12/12, full E2E 165/0/0/0, pgTAP 31 files / 1160 tests, code review 0 critical / 4 warning / 6 info (advisory, in 162.1-REVIEW.md). Authenticated entity-read quals reordered to variant B with a structural order monitor; anon storage-read residual accepted; storage cleanup now actually deletes (whitelisted single-object DELETE, entity-folder enumeration, answer-photo trigger); every multi-row provider read paged via fetchAllRows; a closed project is seedable (perm-closed-project) and shows voters the maintenance page while logins and grant-holder preview work. Prior: 2026-08-14 after completing Phase 139 (Single-Source Sweep Findings — Confirm or Withdraw; ASSERT-01) — 7 plans across 7 waves, verified 4/4, 15 confirmed / 0 withdrawn, zero product code shipped, source tree byte-identical, unit suite 21/21 turbo tasks green (E2E not run — empty scoped diff). One live OIDC 400/500 defect and six unenumerated F19-class sites recorded, not fixed. Prior: 2026-08-12 starting milestone v2.15 (Trustworthy Foundations — Guards, Seed Data & CI Coverage) — added Current Milestone section + 7 target-feature groups covering 13 work items, flipped Active and Current State to v2.15. Scope: the four items queued in ROADMAP §Backlog at v2.14 close, plus DEF-135-04 waiver discharge and eight scaffolding gaps selected from a backlog scan (fake-guard sweep remainder, E2E served-app assertion, frontend-wide svelte/store guard, strict dev-seed template typing, broken default template, SQL lint in CI, secrets scanning, RETURNS TABLE nullability audit). Two decisions deliberately deferred to phase research: visual-gate absolute-cap vs bounded-capture, and fix-or-skip for the three Experimental packages. Candidate-app a11y fallout owned in-milestone. Phase numbering continues at 137. Prior: 2026-07-23 after completing Phase 132 (Milestone-Close Green Gate + svelte-check Zero Flip; HARDN-02 + TYPE-10) — 4 plans incl. gap-closure 132-04 (20-error lint remediation), verified 14/14 after same-session bookkeeping-gap closure, milestone-close gate full E2E 129/0/0 ×3 cold-start + static gates green + svelte-check 0-absolute CI gate live + anchor recorded, code review 0 critical / 1 warning / 2 info (WR-01 advisory carried to next-milestone triage). v2.14 requirements 48/48 complete — next: `/gsd-complete-milestone`. Prior: 2026-07-22 after completing Phase 131 (E2E Reliability Hardening — Deferred Flake/Race Triage; HARDN-01) — 5 plans, verified 5/5, all 7 flake/race todos terminally disposed (2 FIXED, 5 CLOSED-AS-STALE), targeted 3× gate 15/15 green, code review 0 critical / 2 warning / 1 info, 1 new candidate-journey load-flake escalated to Phase 132 as a filed todo. Prior: 2026-07-19 after completing Phase 130 (E2E Specs — New-Feature Coverage; EQTYP-01/02/03 + EFLOW-02) — 6 plans, verified 5/5, specs-only, D-05 gate full suite 3× green (128/0/0 each) + 4th independent verifier run, code review 0 blocker / 5 warning / 3 info (WR-01 leaf-project preclear race routed to Phase 131), 2 pre-existing product bugs deferred to backlog. Prior: 2026-07-18 after completing Phase 129 (New-Feature Build — Question Inputs + Alliance Render + Nominations Fetch; UNBLK-01/02/04/05/06) — 9 plans incl. gap-closure 129-09 (D-07 voter multi-choice persistence gate), re-verified 5/5, E2E 125/0/0, code review post-closure 1 pre-existing critical (advisory) / 2 warning / 3 info, 3 backlog todos auto-closed. Prior: 2026-07-17 after completing Phase 128 (svelte-check → 0 — Long-Tail, Tests & Docs; TYPE-07/08/09) — 5 plans, verified 8/8 + UAT 1/1, monorepo svelte-check 0/0, E2E 125/0/0 (×3 green runs incl. post-review-fix), code review 0 blocker with 4 fixes applied + 1 falsified-and-reverted, SECURITY.md 11/11 closed. Prior: 2026-07-16 after completing Phase 127 (svelte-check → 0 — Adapter Layer & Contexts; TYPE-05/06) — 3 plans, verified 8/8, svelte-check 46→24 exact (all 5 target files at 0), E2E 125/0/0, code review 0 critical. Prior: 2026-07-16 after completing Phase 126 (svelte-check → 0 — supabaseDataProvider; TYPE-04) — 5 plans, verified 8/8, svelte-check 133→46 exact (target file 0), E2E 125/0/0, code review 0 critical. Prior: 2026-07-15 after completing Phase 125 (svelte-check → 0 — Trivial Tier; TYPE-01/02/03) — 4 plans, verified 12/12, svelte-check 151→133 exact, E2E 125/0/0, code review 0 critical. Prior: 2026-06-18 after completing Phase 123 (Svelte 5 Idiom Polish — Lifecycle & Reactive-State; RUNES-01/02/05) — 4 plans, verified 4/4, code review 0 critical (2 warning / 3 info, advisory), D-03 acceptance gate green incl. full E2E 125/125; RUNES requirements stay in REQUIREMENTS.md until v2.14 milestone close (Phase 124 lock-in still pending). Prior: 2026-06-14 starting milestone v2.14 (E2E Coverage Expansion + Svelte 5 Idiom Polish + svelte-check Zero) — added Current Milestone section + 7 target-feature categories, flipped Active to v2.14, after a 4-agent prep audit (feature/settings inventory, E2E coverage gaps, type/svelte-check health = 151 errors concentrated in supabaseDataProvider, 52-todo backlog triage). Scope decisions: close coverage-unblocking product gaps (multi-text + multi-choice categorical) but drop voter open-comment/required-info as not-applicable; clear svelte-check to literal 0 incl. admin; fold deferred flake/race todos in after staleness triage; full Svelte 5 idiom polish. Phase numbering continues at 118. Prior: 2026-06-13 after shipping milestone v2.13 (Context-as-Class Migration) — 12 phases (106-117), 34 plans, 15/15 v1 REQs satisfied, milestone-close green gate E2E 95/95 ×3 + unit + types + lint green; moved all v2.13 requirements to Validated, flipped Active to no-active-milestone, logged 6 v2.13 Key Decisions. Prior: 2026-06-12 starting milestone v2.13 (Context-as-Class Migration) and superseding the attempted v2.12 (Runes-Native Cleanup). v2.12 was archived (`milestones/v2.12-*`, `milestones/v2.12-phases/`, MILESTONES.md superseded entry) after the context-as-class decision (spikes 017–023) overtook its Phase 102 handle-idiom approach mid-Phase-103; flipped Current Milestone + Active + Current State to v2.13 and folded v2.12's Store→State rename + straggler clearance + green gate into the new milestone's end. Previous: 2026-06-09 after completing Phase 102 (Handle-Idiom Spike, HANDLE-01). Prior: 2026-06-07 after completing v2.11 (Svelte 5 Runes Migration + View Transitions, verdict `tech_debt`, 22/22 REQs)._

_Last updated: 2026-11-28 — milestone v2.18 started in workstream `contestant-production` (Contestant App production readiness for Nuorten vaalikone 2027). Only additions; the v2.16 and v2.17 sections are untouched._

_Last updated: 2026-12-10 after Phase 211 (Ranking answers in the data model and matching; workstream `preference-order`, milestone v2.19) — DATA-01..03 and MATCH-01..05 complete: `PreferenceOrderQuestion` in `@openvaa/data`, the pairwise encoding in `@openvaa/core`, `RankedPreferenceQuestion` in `@openvaa/matching`, bucket-average Borda party imputation in the frontend. 4 plans, verified 5/5, full E2E 1018/1018, code review 0 critical / 4 warning / 5 info (review fixes: Borda yields the partial order its scores support per the operator's WR-01 ruling; spike route removed, its source stashed in `.planning/spikes/044-preference-order-demo/source/`). Only additions._

_Last updated: 2026-12-10 after Phase 213 (Shared ranking input; workstream `preference-order`, milestone v2.19) — INPUT-01..04 complete: `RankingInput` in `apps/frontend/src/lib/components/ranking/` (pool and move buttons, pointer/touch drag, D-10 announcements, Start over / remove by bounds) reached through `Input`'s `ranking` kind and both apps' question inputs; ordered multiple-choice now shares `OrderedSelection`. 3 plans, re-verified 5/5 after a wording gap, code review 0 critical / 4 warning / 8 info all fixed, preference-order question added to the e2e/base seed and both journeys, full E2E 1018/1018. Only additions._

_Last updated: 2026-12-11 after Phase 214 (Ranking answers in the Contestant App; workstream `preference-order`, milestone v2.19) — CAND-01 and CAND-02 complete: an emptied ranking deletes the stored answer on the questions overview, the question page (through Save) and the profile; an out-of-bounds info ranking blocks the profile Save; the answer store drops saved deletions. 2 plans, verified 3/3, code review 0 critical / 2 warning fixed, contestant-journey step 18.8, full E2E 1018/1018. Only additions._

_Last updated: 2026-12-11 after Phase 215 (Ranking questions in the Voter App; workstream `preference-order`, milestone v2.19) — VOTER-01..04 complete: `RankingDisplay` and `RankingCompare` in `lib/components/ranking/`, ranking branches in `EntityOpinions`, `InfoAnswer` and `EntityInfo`, a jsdom axe helper, a `matchState` test through the real matching algorithm, two voter-journey checks. 2 plans, verified 4/4, code review 1 warning / 1 info fixed, full E2E 1018/1018. Only additions._

_Last updated: 2026-12-11 after Phase 216 (Ranking questions end to end; workstream `preference-order`, milestone v2.19) — DEV-01..03 complete: base E2E info ranking, demo-template rankings, voter score proof, contestant profile and preview rankings, docs site, matching README and skills; INPUT-05 partial (axe scans +8, 7-locale inventory complete; the VoiceOver walk deferred by operator ruling to a follow-up that automates it). 4 plans, code review 1 warning / 5 info fixed, full E2E 1027/1027. Only additions._

_Last updated: 2026-12-11 after the v2.19 milestone (Preference-Order Question Type; workstream `preference-order`) — milestone completed and archived: a Last Shipped section added, DATA-01..03, MATCH-01..05, DB-01..03, INPUT-01..04, CAND-01..02, VOTER-01..04 and DEV-01..03 moved to Validated, INPUT-05's deferred walk carried in Active, the Future Requirements and five v2.19 Key Decisions added, a Context line on question types. Other workstreams' sections untouched._

_Last updated: 2026-12-12 at the start of milestone v2.21 (Admin App — Component Harmonisation & Question Editing; workstream `admin-content`) — a Current Milestone section and an Active entry added. Other workstreams' sections untouched._

_Last updated: 2026-12-14 after the v2.22 milestone (Faster Tests, CI Tooling and Low-Attention Debt; workstream `test-speed-debt`) — milestone completed and archived: a Last Shipped section added. Other workstreams' sections untouched._

_Last updated: 2026-12-15 after the v2.22.1 milestone (Milestone Code Debt and Planning-Reference Sweep; workstream `test-speed-debt`) — milestone completed and archived: a Last Shipped section added and the v2.22 section relabelled Previous. Other workstreams' sections untouched._

_Last updated: 2026-12-15 after the v2.22.2 milestone (Operator Rulings Follow-ups; workstream `test-speed-debt`) — milestone completed and archived: a Last Shipped section added and the v2.22.1 section relabelled Previous. Other workstreams' sections untouched._

_Last updated: 2026-12-12 at the start of milestone v2.20 (Voter App — Readiness for Production Release; workstream `voter-production`) — a Current Milestone section and an Active entry added. Other workstreams' sections untouched._

_Last updated: 2026-12-18 after the v2.21 milestone (Admin App — Component Harmonisation & Question Editing; workstream `admin-content`) — milestone completed and archived: the Current Milestone section replaced by a Last Shipped section, KIT, MODEL, MANAGE, EDIT, IO and CLOSE requirements moved to Validated, the Active entry and Future Requirements updated, seven v2.21 Key Decisions added. Other workstreams' sections untouched._

_Last updated: 2026-12-23 at the start of milestone v2.24 (Admin App — Complete; workstream `admin-content`) — a Current Milestone section added. Other workstreams' sections untouched._

_Last updated: 2026-12-26 at the start of milestone v2.25 (Guided Project Creation; workstream `project-setup`) — a Current Milestone section added. Other workstreams' sections untouched._
