---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 08
subsystem: admin-layout
tags: [admin-app, layout, admin-kit, e2e, uat-gap, close-01]
requires: []
provides:
  - "routes/admin/+layout.svelte: the shared Layout inside a full-width shell (data-testid=\"admin-shell\")"
  - "lib/admin/components/page/: the kit component AdminPage (MainContent with a full-width content column, an optional prose ingress at 36rem, heading and primaryActions passed through)"
  - "eleven protected Admin pages on AdminPage"
  - "admin-access: two layout: tests (window fill at 1280 and 390 px; full-width content column, prose at reading width)"
affects: [248-09, 248-10, 248-11, 248-12, 248-13, 248-14, 248-15, 248-16, 248-17]
tech-stack:
  added: []
  patterns:
    - "Admin page frame: every protected Admin page renders through AdminPage; prose goes in the ingress snippet, everything else in the full-width children column"
    - "Admin shell: the admin layout wraps the shared Layout in a w-full flex column so the app fills app.html's centred body column without touching Layout.svelte"
key-files:
  created:
    - apps/frontend/src/lib/admin/components/page/AdminPage.svelte
    - apps/frontend/src/lib/admin/components/page/AdminPage.type.ts
    - apps/frontend/src/lib/admin/components/page/AdminPage.svelte.test.ts
    - apps/frontend/src/lib/admin/components/page/index.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-08-e2e.md
  modified:
    - apps/frontend/src/routes/admin/+layout.svelte
    - apps/frontend/src/routes/admin/layout.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/contestants/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.svelte
    - tests/tests/specs/admin/admin-access.spec.ts
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-applied-versions.txt
decisions:
  - "The Admin App fills the window through a full-width wrapper in its own layout; the Layout.svelte fallback was not needed and no v2.20-owned file changed"
  - "AdminPage's attributes are typed as MainContent's (SvelteHTMLElements['main']), because a div's attribute type is not assignable to MainContent's props"
  - "The layout: tests use the admin's stored session (as the spec's first describe does) instead of signing in through the form"
metrics:
  duration: "about 4 h 10 min (targeted runs of 69.8, 64.1 and 70.6 min)"
  completed: 2026-12-17
  tasks: 3
  files: 20
---

# Phase 248 Plan 08: Full-width Admin layout Summary

The Admin App now fills the window: its layout wraps the shared `Layout` in a `w-full` flex column, and a new kit component, `AdminPage`, gives every protected Admin page except the front page a content column as wide as the page, with only the title and a prose ingress at the 36rem reading width (UAT gaps 1 and 2).

## What was done

- **Task 1** (`6d6c9b5cd`, type fix `5eef0ce4a`): `routes/admin/+layout.svelte` renders `<Layout>` inside `<div class="flex min-h-dvh w-full flex-col" data-testid="admin-shell">`. The sign-out `Alert` stays outside it. `lib/admin/components/page/` holds `AdminPage`: it composes `MainContent` with `contentClass="!max-w-none !items-stretch gap-lg"`, renders an optional `ingress` in `data-testid="admin-page-ingress"` (`mx-auto w-full max-w-xl text-center`) and the children in `data-testid="admin-page-content"` (`flex w-full flex-col gap-lg`), and passes `heading` (with `titleClass="!max-w-none"`) and `primaryActions` straight on. The unit tests were seen red first: `AdminPage` was missing, and the new layout case failed against the old layout. Then green.
- **Task 2** (`89fd26c64`): the eleven pages import `AdminPage` from `#lib/admin/components/page/index.ts`. The intro or description paragraphs of the questions list, contestants, pending tasks, question info and argument condensation pages moved into `ingress`. The question-info and argument-condensation forms lost `max-w-xl`, and their `FeatureJobs` lists became ordinary children with no `max-w-4xl` wrapper. The jobs page's `fullWidth` content became children (its outer wrapper was dropped, because the content column gives the same gap). The contestant page's `heading` and the jobs page's `primaryActions` are unchanged. The per-page `gap-lg flex w-full flex-col` wrappers on the editor and category pages stay; they are harmless.
- **Task 3** (`8712181ff`, evidence `dddba1f7a`): two `layout:` tests in `admin-access.spec.ts` under `test.describe("the Admin App's layout")`. They failed red on the old tree, then passed in a pre-commit run and in a targeted run after the last code commit.

## Diagnosis

The plan's diagnosis is **confirmed, with one correction**. `app.html`'s `items-center` body column shrinks the width-less root `div` of `Layout.svelte` to its max-content width. The red run measured the header 664 px narrower than a 1280 px window on the admin home. The wrapper alone fixed it, so the fallback was not needed. The commit that removed the width is `904babdd2` (2026-12-12), not `2a8fd08df`. `904babdd2` replaced the DaisyUI `.drawer` root, which has `width:100%` in DaisyUI 5.8.2, with the `ModalContainer` menu and a plain flex root. `2a8fd08df` kept the `.drawer`. v2.20's `Layout.svelte` still uses `.drawer`, and `904babdd2` is not in v2.20. See `evidence/248-08-e2e.md` § Root cause.

## Not migrated

- **The Admin front page** (`routes/admin/(protected)/+page.svelte`) is v2.20-owned. Its content is two centred prose paragraphs and a column of links, which already reads as prose. The shell fix makes it fill the window without touching the file, and the `layout:` test measures it on the home at both widths.
- **The entry pages** (login, forgot-password, password-reset, email-sent) keep their single narrow form. Whether they should change is an open decision for the operator.

## Runs and deltas

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-08-red` | `89fd26c64` + old Task 1–2 files | 1 | 997: 995 passed, 2 failed (exactly the two new tests) | 69.8 min |
| `tests/e2e-runs/248-08-pre` | `89fd26c64` + uncommitted spec | 0 | 997/997 | 64.1 min |
| `tests/e2e-runs/248-08-green` | `8712181ff` | 0 | 997/997, 123 projects | 70.6 min |

`--project admin-access` covers every `admin-*` project and `perm-question-drafts`, so one run covers the whole targeted set. None was void. Project pins against `248-full`: verdict OK, REMOVED empty, ADDED the two `layout:` titles. Deltas: `admin-access` +2 (17 to 19), every other project +0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] AdminPage's attribute type**
- **Found during:** Task 2 (`yarn workspace @openvaa/frontend check`)
- **Issue:** The plan typed `AdminPageProps` on `SvelteHTMLElements['div']`. `MainContent` types its props as a `main` element's, and svelte-check rejected the spread (2 errors).
- **Fix:** `AdminPageProps = SvelteHTMLElements['main'] & {…}`, and the docstring now says the attributes are passed on to `MainContent`.
- **Files modified:** `AdminPage.type.ts`, `AdminPage.svelte`
- **Commit:** `5eef0ce4a`

**2. [Rule 1 - Plan's evidence] Root-cause commit corrected**
- `2a8fd08df` did not remove the `.drawer` wrapper; `904babdd2` did. The evidence records the correct commit and how it was confirmed.

**3. Red failure of the second test differs from the plan's prediction**
- On the old tree, `admin-page-content` does not exist, so the content-column test failed on the missing element rather than on a measured 36rem column. It is still red for gap 2's defect, and it did not fail for any other reason.

**4. Content-column gap**
- `AdminPage` adds `gap-lg` to `MainContent`'s content column (not in the plan's class list), so the ingress and the content keep the spacing the pages' `mb-md`/`mb-lg` paragraphs had.

**5. Sign-in for the layout tests**
- The `layout:` tests use the admin's stored session, as the spec's first describe does, instead of the form sign-in helper. The project already runs under that session, and the tests do not sign out.

## Gates

- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings (after `5eef0ce4a`)
- `yarn workspace @openvaa/frontend test:unit`: 518 files passed, 1 skipped; 14388 tests passed, 33 skipped
- `yarn lint:check`: exit 0 (only existing warnings in files this plan did not touch)
- `yarn assert:admin-kit-markup`: 0 findings
- `yarn workspace @openvaa/supabase typecheck` (Deno cache warmed): exit 0
- Staged-path guard: empty before every commit

## Known Stubs

None.

## Self-Check: PASSED
