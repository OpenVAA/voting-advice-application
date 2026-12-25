# Phase 289 context: Contestant accounts and filters

**Goal:** an admin finds the contestants who need help and gets them signed in. Requirements USER-01 to USER-03. Started on the coordinator's go-ahead (2026-12-24), not the operator's own, so the phase waits for the operator's review. Same branch, local test mail only, no pull request, nothing deployed.

## Decisions
- **D-01 The admin chooses the link.** An account gets a password reset link or a sign-in link, each button named by what arrives. An invitation has no account to reset, so it gets a sign-in link only.
- **D-02 The rule of "unanswered" is counted in the database,** since a page of a filtered list needs the whole project counted. The Contestant App keeps its own functions; one set of cases runs through both.
- **D-03 The filters live in the page's address,** as the earlier ones do, so a filtered list can be linked to and Phase 290 can mail it.
- **D-04 The party filter is on the Candidates tab only.** A candidate belongs to a party through a nomination.
- **D-05 Administrators' own accounts are left out** (assumption A2).
