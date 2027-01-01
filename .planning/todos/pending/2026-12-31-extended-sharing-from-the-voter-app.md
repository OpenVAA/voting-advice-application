---
created: 2026-12-31
title: Extended sharing of results and other links from the Voter App
area: frontend
tags: [voter, frontend, sharing, feat]
keywords: [share, short-url, saved-link, bookmarks, deep-link, question-link, what-do-you-think]
source: "Operator, on PR #1041"
files:
  - apps/frontend/src/lib/dynamic-components/bookmarks/BookmarksExport.svelte
  - apps/frontend/src/lib/utils/bookmarks.ts
  - apps/frontend/src/lib/utils/entityText.ts
  - apps/frontend/src/lib/routes/
---

## Problem

The voter can take along little that opens again. The bookmarks are copied or mailed as text with one link, to the app itself, because a link to a nomination carries four UUIDs and a list of such links fills an email link after a handful. A question has a long URL too, and an answer cannot be shared at all.

## Solution

Asked for:

1. **Share bookmarks as a saved link:** one link that opens the list for whoever gets it.
2. **Shorter URLs for contestants and nominations.**
3. **Shorter URLs for questions,** and with one the voter can share their answer to a single question with "What do you think?".

To decide:

- where a saved list lives: in the link itself (nothing stored, long lists get long links) or on the server (needs a retention time, a limit and an entry in `security/SYSTEM.md`);
- whether a shared list holds the match scores, which tell something of the sender's answers;
- a shared answer is a political opinion and leaves the device: it needs the voter's explicit act, must not reach analytics or logs with an identifier, and the receiver should see it as someone else's answer without it being set as their own;
- the short-id scheme, its collisions and what happens to old URLs. See `results-url-refactor-followups.md`, items 1, 4 and 5; plan the two together.
