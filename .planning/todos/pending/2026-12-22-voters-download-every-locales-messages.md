---
created: 2026-12-22T00:00:00.000Z
title: "A first visit downloads the messages of all seven locales, the Admin App's included"
area: frontend / performance
source: phase 229 (workstream voter-production), decision D-08, 229-D08-SLOW-LOAD.md
files:
  - apps/frontend/paraglide.options.ts
  - apps/frontend/src/lib/i18n/wrapper.ts
  - apps/frontend/src/lib/i18n/init.ts
  - apps/frontend/messages
tags: [i18n, bundle-size, performance, voter-app, design-change]
keywords: [paraglide, messages, locale, chunk, code splitting, first visit, brotli]
---

## Problem

The production build puts the compiled messages of all seven locales, the Admin App's included, into one chunk that every page loads. A voter on a first visit downloads 343 KB of messages out of about 650 KB in all (Brotli), although they read one locale and never the Admin App.

| | Merge base 77965c408 | 03730ee5c |
| --- | --- | --- |
| Messages chunk, Brotli | 244 KB | 343 KB |
| Messages per locale | 1206 | 1924 |

It grows with every message added to any of the apps, times seven. Measured in 229-D08-SLOW-LOAD.md; how much it delays a voter on a slow connection was not measured.

## Solution

A design change that belongs in a phase of its own. Two independent parts:

1. Load only the visitor's locale. `src/lib/i18n/wrapper.ts` imports every message as a namespace (`import * as m from '#lib/paraglide/messages.js'`) and looks keys up by name, so nothing can be left out of the bundle today. Find out what the installed Paraglide version offers for per-locale loading, and how it fits server rendering, the `url` locale strategy and the runtime translation overrides.
2. Keep the Admin App's messages, and perhaps the Contestant App's, out of the Voter App's bundle.

Decide first whether a language switch may cost a request or a full page load. Record the size of a first visit before and after, and consider a size check in CI so that it does not grow back unseen.
