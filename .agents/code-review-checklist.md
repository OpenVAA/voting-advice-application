# Code Review Checklist

When performing code review, double check all of the items below:

- [ ] Confirm that the changes solve the issues the PR is trying to solve partially or fully.
- [ ] Review the code in terms of the [OWASP top 10 security issues](https://owasp.org/Top10/).
- [ ] Verify that the code follows the [Code style guide](<apps/docs/src/routes/(content)/developers-guide/contributing/code-style-guide/+page.md>).
- [ ] Avoid using `any` at all costs. If there is no way to circumvent using it, document the reason carefully and consider using `@ts-expect-error` instead.
- [ ] There is no code that is repeated within the PR or elsewhere in the repo.
- [ ] All new components, functions and other entities are documented
- [ ] The repo documentation markdown files are updated if the changes touch upon those.
- [ ] If the change adds functions available to the user, tracking events are enabled with new ones defined if needed.
- [ ] Any new Svelte components that have been created follow the [Svelte component guidelines](<apps/docs/src/routes/(content)/developers-guide/contributing/code-style-guide/+page.md>).
- [ ] Errors are handled properly and logged in the code.
- [ ] Troubleshoot any failing checks in the PR.
- [ ] Check that parts of the application that share dependencies with the PR but are not included in it are not unduly affected.
- [ ] The changes pass the [WCAG A and AA requirements for accessibility](https://usability.yale.edu/web-accessibility/articles/wcag2-checklist).
- [ ] The changed parts of the app are fully usable with keyboard navigation and screen-reading.
- [ ] Nothing hard-codes a default or fallback locale (such as `'en'`): frontend code reads it with `getDefaultLocale()` from `#lib/i18n/index.ts` (the project's default locale), and code outside the frontend with `defaultLocaleCode(staticSettings.supportedLocales)` of `@openvaa/app-shared` (the `isDefault` entry, otherwise the first), never from a read of `isDefault` of its own, so a deployment whose default is another language behaves the same.
- [ ] Tests assert behaviour, not incidentals: no exact counts that grow with the codebase (use a ceiling or derive the expected set from its source), no exact versions a declared range allows, and no assertions on the wording of docstrings or comments.
- [ ] Documentation is added wherever necessary. This includes updating the possibly affected entries in the [Developers’](<apps/docs/src/routes/(content)/developers-guide>) and [Publishers’ Guides](<apps/docs/src/routes/(content)/publishers-guide>).
- [ ] Every comment the PR adds or changes follows [Comment Hygiene](/CLAUDE.md#comment-hygiene): no historical narrative, no planning references beyond a bare `see phase N` / `see spike N`, no notes addressed to the reviewer (or, if unavoidable, tagged `[PR review]` and removed before merge), and present only where the code cannot explain itself.
- [ ] The commit history is clean and linear, and the commits follow the [commit guidelines](<apps/docs/src/routes/(content)/developers-guide/contributing/contribute/+page.md>)
- [ ] The PR does not contain fixes of itself: commits touching the same files or feature are squashed, so the history shows only the final outcome.
- [ ] Purely formatting changes are, as far as possible, in their own commit, separate from the substantive ones.
- [ ] Every commit containing migrations or other database changes carries a `[db]` tag, e.g. `fix[db]: foo table`.

### Shipping a Large Branch

_Apply when a long-lived branch is restructured into a stack of review PRs — see `Skill("ship-review-stack")` for the procedure._

- [ ] Planning records are in one commit, other documentation in one commit, and tests in one commit.
- [ ] The stack's top reproduces the source branch byte for byte; the original reiterative history is kept in a backup worktree only until review ends.

### E2E Tests

_Apply when changes touch `tests/`._

- [ ] A new page-object fixture stays near the size of the existing ones: under about 150 effective lines. One that grows past that is usually carrying steps that belong elsewhere.
- [ ] A step that only one spec uses lives in that spec, not in a shared fixture.

### Supabase Backend

_Apply when changes touch `apps/supabase/` or database-related code._

- [ ] New content tables include all common columns (id, project_id, name, external_id, etc.) with correct types and defaults. There is NO per-row PUBLICATION column: public visibility is section 3.4's all-of rule (the project is open for voters, the nomination is confirmed, every entity that nomination links is confirmed), with one exception: `questions` and `question_categories` carry `draft`, an editorial state that hides a row (and, on a category, every question in it) from everyone without `project.edit_questions` and is never a second answer to "is this public". A new content table adds no such flag.
- [ ] RLS is enabled on new tables with at least the standard 5-policy pattern (anon_select, authenticated_select, admin_insert, admin_update, admin_delete).
- [ ] RLS policies use `(SELECT auth.uid())` and `(SELECT auth.jwt())` scalar subqueries — never bare function calls.
- [ ] RLS policies specify `TO anon` or `TO authenticated` — never omit the role target.
- [ ] New SECURITY DEFINER functions set `search_path = ''` and use schema-qualified calls.
- [ ] New tables have B-tree indexes on `project_id` and any FK columns.
- [ ] Triggers follow naming conventions: `set_updated_at`, `validate_{thing}`, `enforce_{constraint}`.
- [ ] pgTAP tests follow the transaction boundary pattern (BEGIN/ROLLBACK) and use `create_test_data()` for fixtures.
- [ ] pgTAP assertions use correct patterns: `ok()` for positive, `lives_ok()`+`is()` for silent RLS denial, `throws_ok()` for expected errors.

### Action Chain

_Apply when changes add or change a write, a Command, a context method or a method of a data API interface._

- [ ] Access checks and content rules are made in the database, so that they hold however a write arrives. A check in the app only words or warns of what the database refuses.
- [ ] Writes, and the reads that go with them, are methods of the abstract interfaces in `apps/frontend/src/lib/api/base/`, which name nothing of Supabase or Postgres. The Supabase class implements every method.
- [ ] A write of the Admin App, or of what the Contestant App stores for its user, except the details an identity-provider account saves on arrival and the preferred locale, is a Command that carries out a writer method of the same name, or composes or narrows some and says why. Its handler is given its context, whose `writer` makes every read and write, never a database client; only a Command that starts a job uses `jobRequest`.
- [ ] Components call it through their app's context, and the caller and the server share one payload schema.

### View Controllers

_Apply when changes add or change a view, a load, a layout, a menu or a navigation of the Voter App or the Contestant App._

- [ ] What a view needs is a condition of the app's view controller (`apps/frontend/src/lib/voterFlow/controller.ts` or `contestantFlow/controller.ts`), never an `if` of a load, a page or a menu. A rule that another module owns, such as a gate or a setting, is a fact the controller reads.
- [ ] A load redirects only through the controller's callers in `follow.ts`. A page or component moves the user with a Command or `flow`, not with `goto`.
- [ ] Something a voter can do is a Command, with a description a program can act on, and no component changes the voter's data another way.
- [ ] A new fact is read on the server too when the server must decide with it, and the controller's tests try it in combination with the others.
- [ ] No code or test reads an id off an address: an address carries short ids. A new parameter that names a row is listed in `apps/frontend/src/lib/routes/addressIds.ts`.

### Supabase Adapter

_Apply when changes touch `apps/frontend/src/lib/api/adapters/supabase/`._

- [ ] Adapter classes use the supabaseAdapterMixin with `init({ fetch })` for SSR compatibility.
- [ ] Row mapping uses COLUMN_MAP/PROPERTY_MAP from `@openvaa/supabase-types` for snake_case to camelCase conversion.
- [ ] Auth operations use `safeGetSession()` (not `getSession()`) for route guards.
- [ ] Frontend code reads the project from the request (`event.locals.projectId`, `page.data.projectId` or the data adapter's `projectId`), never from `PUBLIC_PROJECT_ID`. This includes a computed variable name, which `yarn assert:project-id-reads` cannot see.

### Edge Functions

_Apply when changes touch `apps/supabase/supabase/functions/`._

- [ ] Edge Functions decide authority by asking `user_can` through the caller's own token (the shared `callerMayOnProject` helper in `callerAuthority.ts`), never by reading the grants claim in TypeScript, and refuse before any service-role client exists.
- [ ] Edge Functions create their privileged database client with the project's secret key, read through `apps/supabase/supabase/functions/_shared/apiKeys.ts`, never from a variable of their own.
- [ ] Error responses include appropriate HTTP status codes and descriptive error messages.

### Security and privacy policy

_Apply to every change. The rules and their sources are in `security/POLICY.md`; this is the short form._

- [ ] Content a user can write is rendered as text or through the strict sanitizer, never through `{@html}` with the loose one (rule 2.3).
- [ ] A new field a contestant or the public can write has a size limit in the database (rule 2.16).
- [ ] A new category of personal data, a new recipient of it or a new purpose is entered in `security/SYSTEM.md` with its retention (rules 2.8, 2.9).
- [ ] What the Voter App keeps about its user in the browser is an item of `VOTER_DATA` (`apps/frontend/src/lib/privacy/voterData.ts`), which says where it is kept and what clears it. No other code decides either.
- [ ] Nothing a voter answers leaves the device without consent, and never with an identifier (rule 2.10).
- [ ] A new use of an AI model is in the inventory of `security/SYSTEM.md`, receives users' text only as delimited data, and its output reaches voters only after a person's review, labelled (rules 3.1, 3.4, 3.8).
- [ ] A change to sign-in, sessions, access rules or tenancy re-judges the register rows whose evidence it touches (rule 9.4).
