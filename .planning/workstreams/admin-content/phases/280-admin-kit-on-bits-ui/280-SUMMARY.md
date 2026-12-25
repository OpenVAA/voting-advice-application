---
phase: 280
status: complete
requirements-completed: [CORE-05, CORE-06]
requirements-open: [CORE-03, CORE-07]
---
# Phase 280 summary: Admin Kit on bits-ui

**Delivered**
- `bits-ui` 2.24.1 and `@internationalized/date` 3.12.4, importable only from `lib/admin/components/**`; `Dialog` and `AlertDialog` banned. `yarn check:voter-bundle` runs in CI after the build.
- Kit components `Picker`, `ActionsMenu`, `Popover`, `DateField`, `FilterBar`, `SelectionBar` with `createRowSelection`, `CollectionList`, `EditorForm`, and `defineListQuery` for a list's address.
- Contestants, Pending tasks, Support and Questions run on `CollectionList`; the question and category forms on `EditorForm`.
- Navigation and front page list their pages in groups and leave out those that need a permission the caller lacks.

**Deviations**
- The question category header keeps its Publish and Delete buttons (280-05): publishing is a primary action. `ActionsMenu` and `DateField` therefore have no page yet; Phases 281 and 282 are the first to use them.
- `CollectionList` does not sort. Sorting needs each collection's column description, so it goes to Phase 281 and CORE-03 stays open until then.
- `EntityFieldsForm` moves in Phase 283 (D-16), so CORE-07 stays open until then.

**Behaviour changes**
- The lists share one form for search and filters: Apply submits both, Clear clears both. Filters in use are shown as removable links.
- A page past the last says so and links to the first page, in every list.
- A parameter given more than once in an address falls back to its default in every list.
- The question lists' and forms' near-identical messages moved to `adminApp.common.filters` and `adminApp.components`.

**Changes to shared files** (D-11)
- `components/icon/icons.ts`: `calendar` and `more`. The downstream contract page lists them.
- `app.d.ts`: `PageData.permissions`.
- `admin/[[project=uuid]]/(protected)/+layout.server.ts` and `+layout.ts`: `permissions`. The caller's projects are now read on every protected load, not only with a project selection registered.
- `(protected)/+page.svelte` (v2.20 edits it): groups. v2.20's Branding item goes into `ADMIN_FEATURE_PAGES` with a group and a permission.
- `messages/*/adminApp.common.json`: `filters`, `groups`.
- `.github/workflows/main.yaml`: the voter bundle check.
- `Input`, `Select` and the constituency selectors are unchanged.

**Known residue**
- The library announces a cleared date part as "Empty" in English.
