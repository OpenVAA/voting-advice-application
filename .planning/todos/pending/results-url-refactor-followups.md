---
title: Results URL refactor follow-ups (shorter IDs, multi-election/constituency, upstream voter routes)
priority: medium
created: 2026-04-24
updated: 2026-09-24
context: Carried forward from Phase 62 (Results Page Consolidation) discuss-phase on 2026-04-24. Phase 62 ships the path-based /results/[electionId]/[[entityTypePlural]]/[[entityTypeSingular]]/[[id]] shape for the results subtree only. Three related items are explicitly deferred to keep Phase 62 focused.
tags: [voter, frontend, contexts, feat]
keywords: [results-url, nomination-id, short-ids, deeplinks, sharing, election-selection, constituency, deep-link, persistence, url-params]
github_issues: [782]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "feature"
  type2: "ux"
  size: L
  prod_risk: L
  user_visible: yes
  needs_decision: yes
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Old (Phase 62); results route tree since reshaped in 165.1; re-check which items remain"
---

# Results URL refactor follow-ups

Phase 62 migrated the voter `/results/` subtree to a path-based route shape with typed param matchers:

```
/results/[electionId]/[[entityTypePlural]]/[[entityTypeSingular]]/[[id]]
```

Three related items were explicitly flagged as out of Phase 62 scope and carried forward here.

## 1. Shorter IDs in URLs

Current IDs (election, candidate, organisation) are UUIDs or similarly long identifiers. Resulting URLs:

```
/results/a3bf4c1e-0d5a-4f2b-9e8c-1234567890ab/candidates/candidate/abc123de-...
```

**Problem:** Long, unshareable, no human signal, easy to truncate on copy-paste.

**Direction to explore:**
- Slug-style IDs (e.g., `elec-2026-national` instead of UUID) — requires a slug-generation step at data-provider level plus a reverse lookup.
- Short-hash IDs (e.g., base62-encoded int; 6-8 chars) — compact but opaque.
- Hybrid: election gets a slug, entities keep short-hash — mixed readability.

**Open questions:**
- Where does the ID ↔ slug mapping live? (data-provider cache, edge function, separate lookup table)
- Stability guarantees — if a candidate's name changes, does the slug change? (implies route redirects)
- Collision handling across elections.
- Migration for existing (potentially bookmarked) UUID URLs.

## 2. Multi-election / multi-constituency selection handling

Current voter-flow data model assumes a voter has **one active (election, constituency)** at a time. The Phase 62 URL carries only `electionId`; constituency is resolved from voter session for the list view, or inferable from the candidate's nomination for the drawer view.

**Scenarios not handled:**
- Voter participates in multiple elections simultaneously (e.g., local + national held on overlapping dates).
- Voter crosses constituency boundaries (e.g., moved recently; eligible in both).
- Voter browsing results across constituencies they're not eligible to vote in (exploratory / educational mode).

**Direction to explore:**
- Extended URL schema that carries `constituencyId` explicitly — maybe `/results/[electionId]/[constituencyId]/[[entityTypePlural]]/...`.
- Product decision: is multi-election simultaneous selection supported, or do we lock to one at a time?
- UX: if a voter is in 2 elections, do we present a top-level election picker distinct from the in-results election selector?

## 3. Extend URL-based election/constituency carrying to upstream voter routes

Phase 62 migrated only `/results/`. Other voter routes stay session-based for election/constituency resolution:

- `/questions` — voter question flow; currently resolves election + constituency from voter session
- `/questions/category` — category picker; same
- `/questions/[questionId]` — per-question page; same
- `/elections` — election selector; entry point to establishing the session
- `/candidates` (if exists) — similar

**Problem:** Deeplinks to `/questions/category` opened in a new window will lose the election + constituency context, mirroring the /results problem that Phase 62 fixed.

**Direction to explore:**
- Apply the same `[electionId]` path prefix to the full voter flow:
  ```
  /[electionId]/questions/category
  /[electionId]/results/[[entityTypePlural]]/[[entityTypeSingular]]/[[id]]
  ```
- Or maintain separate subtrees and only fix specific high-deeplink-value routes.
- Product decision: which voter URLs are expected to be shareable? (probably /results/* and individual /questions/[qid]; maybe /questions/category)
- Interaction with Phase 61 (QUESTION-03 category selection + QUESTION-04 candidate-questions testIds) — schedule to avoid double-migrating routes.

## 4. Address by nominationId, not entityId — drop id from search params

Surfaced during Phase 64 manual smoke (2026-04-28). The current results
drawer route is `/results/[entityTypePlural]/[entityTypeSingular]/[id]`
where `[id]` is the entity id, with `nominationId` carried as a search
param (`results/+layout.svelte:169`
`page.url.searchParams.get('nominationId')`). Two problems with this:

- **Wrong identifier semantics.** A candidate is one entity but can have
  multiple nominations (different elections / constituencies). The URL is
  trying to address a nomination but uses the entity id, then disambiguates
  with a side-channel search param. Addressing the nomination directly is
  the correct primary key for "this candidate-in-this-race".
- **Search-param drift.** Carrying `nominationId` (and the URL also
  carries `electionId` + `constituencyId`) means deeplinks have a tail of
  query string that the path already implies. Bookmarks and shares grow
  noisier than necessary.

**Direction to explore:**
- Switch to `/results/[entType]/[nominationId]` as the primary detail
  route. Server- or load-resolve nominationId → (entityId, electionId,
  constituencyId) so the rest of the page wiring keeps working.
- Drop `nominationId` from search params entirely. Audit
  `electionId` / `constituencyId` for the same — once the nomination
  pins the (election, constituency, entity) tuple, those query params
  are redundant for the drawer route.
- Coordinate with the cross-type edge case
  (`results/organizations/candidate/[id]` — see `results/+layout.svelte`
  routing comment at line 10) so the `[entType]` segment correctly
  identifies what the path-id refers to.
- Migration plan for any inbound bookmarks on the legacy entity-id +
  query-param shape (likely just a redirect resolver in the route's
  `+page.ts`).

**Open questions:**
- Where does the `[entType]` segment refer — the nomination's
  entity type or the originating list's plural? The current cross-type
  shape lets organizations link to candidate detail; the new shape needs
  to preserve that.
- Single nomination id is enough only when nominations are uniquely
  keyed app-wide. Confirm.
- Interaction with item 1 (shorter IDs) — apply the same shortening
  scheme to nomination ids.

## 5. Sharing links to results and individual nominations (merged from session-storage-election-constituency.md, 2026-04-29)

The `session-storage-election-constituency.md` todo (originally
high-priority, 2026-03-23) proposed moving `electionId` and
`constituencyId` from URL search params to session storage on the
grounds that they "clutter the URL and complicate routing… selections
are per-session state, not shareable via URL." Phase 62 partially
ships the inverse — election is now a path segment for `/results`,
which bakes context into the URL precisely so deeplinks survive
new-window navigation.

The unresolved tension is that **we still don't have a clean answer
for shareable links**:

- A voter wants to text "look at this candidate" → currently the only
  way is to copy the long entity-id URL with `nominationId` query
  param (see item 4 above).
- A voter wants to text "look at the candidates in our constituency" →
  works for the list view, but the URL is still UUID-laden (see item 1).
- A voter wants to text their own results page → the per-voter answer
  state lives in localStorage; the URL doesn't carry it. Sharing the
  URL gives the recipient an empty results state.

**Direction to explore:**

- Item 4 (nominationId-keyed routes) makes the candidate-detail link
  sharable in shape but not in length until item 1 (shorter IDs)
  lands.
- For the voter's *own* results, decide product policy: is the results
  page sharable at all? Options include
  (a) results are private and require the answers in localStorage,
  (b) results can be encoded into a sharable URL token (encoded
  voter answers + entity context — privacy implications), or
  (c) results have a server-issued share token that wraps the answer
  state (server-stored, explicit opt-in, expirable).
- The "send a link to a specific candidate" flow could use the
  candidate-detail route (post item 4) without requiring voter
  answers — it just deep-links to the entity.

**Open questions:**

- What does "share" mean per route? Catalogue each shareable
  voter URL and decide (private / link-with-answers / server-token).
- Do we want session storage to hold the *voter's answers* even though
  election + constituency now live in the URL? The original
  session-storage todo conflated "session state" with "voter
  answer state"; with election+constituency in the URL these are now
  different concerns.
- Interaction with item 4 (nominationId routing) — drawer URLs become
  natively shareable once nominationId is the primary key.

The original `session-storage-election-constituency.md` content is
preserved here (merged 2026-04-29) so the discussion of "URL search
params vs session storage" stays in one place.

## 6. Decided direction for election + constituency selection (operator, 2026-09-24)

Supersedes the open "URL vs storage" question in items 2, 3 and 5 for the
*selection* (not for voter answers, which item 5 still owns).

- **Persist both `electionId` and `constituencyId` in `localStorage`**, so the
  selection syncs across tabs (a `storage`-event listener, or the existing
  `runeLocalStorage` helper if it already propagates cross-tab — check).
  The URL is no longer the source of truth for the selection.
- **Deeplink arrival implies the selection.** When a visitor arrives via
  `/results/{election}/{tab}/{nominationId}`, derive election AND
  constituency from the nomination. On a truncated route
  (`/results/{election}` or `/results/{election}/{tab}`) derive only the
  election. **Prerequisite:** the results URL must first be refactored to
  address the nomination directly — item 4. (Post-Phase-165.1 the route is
  `results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]`, where
  `[id]` is still the entity id.)
- **Tell the user it was chosen for them.** In the implied cases, show a
  `Note` saying the election / constituency were selected for them, with a
  link to change them where a change is possible (e.g. not when only one
  exists).
  - It must **not be a popup or modal**: it must not compete with the entity
    details drawer that the deeplink opens. Render it inline in the results
    page, so the user only sees it after closing the drawer.
  - Mind the Phase-165.1 invariants (CLAUDE.md § Results Navigation Invariants):
    the implication must not add a tracked URL read to the `(located)` load,
    and the Note must not cause a results-subtree remount.
- **Implementation ideas to evaluate:**
  - Do the implication from a **DataRoot fragment** (only the nomination →
    election/constituency tuple), not the full located dataset.
  - Consider **server loading** for the pre-located data (the data needed
    before a selection exists), so the client does not fetch it a second
    time after SSR.

## Related

- `.planning/todos/pending/frontend-project-id-scoping.md` — architecture multi-tenant prep; may interact with URL ID shortening if IDs become project-scoped.

## Acceptance

Success for the full follow-up (whether shipped as one milestone or split):

- URLs for every shareable voter route carry the necessary context (election, constituency if applicable) so new-window deeplinks work without session.
- IDs in URLs are short enough to share verbally / via SMS / in print materials.
- Multi-election/constituency selection is either explicitly supported in the UX or explicitly restricted with a clear product rationale.
- Election + constituency selection lives in localStorage and syncs across tabs; a nomination (or election) deeplink implies it and shows an inline, non-modal Note with a change link (item 6).
- Each shareable voter route has a documented sharing policy (private / link-with-answers / server-token) — see item 5.

## From GitHub issue #782 (2026-11-28)

[#782 feat: save constituency and check when arriving with direct link](https://github.com/openvaa/voting-advice-application/issues/782)

From GitHub #782: remember the voter's last selected constituency (and election) and use it when the voter arrives via a direct link that lacks them, or prefill/validate when the link carries a constituency id. Decide together with the URL-carrying of election/constituency for upstream voter routes (item 3).
