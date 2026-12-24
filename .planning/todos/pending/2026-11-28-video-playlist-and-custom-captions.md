---
created: 2026-11-28
title: Add playlist support to Video
area: frontend
tags: [voter, frontend, ui, improvement]
keywords: [video, playlist, video-controller]
source: "GitHub issue #726"
github_issues: [726, 517]
files:
  - apps/frontend/src/lib/components/video/Video.svelte
  - apps/frontend/src/lib/components/video/Video.type.ts
  - apps/frontend/src/lib/contexts/layout/VideoController.svelte.ts
  - packages/app-shared/src/data/customData.type.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "feature"
  size: L
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "The caption half (GitHub #517) is done; the playlist remains"
---

# Add playlist support to Video

## Origin

Converted from GitHub issue [#726 refactor: `Video` component](https://github.com/openvaa/voting-advice-application/issues/726) on 2026-11-28. The custom captions it also asked for, with [#517](https://github.com/openvaa/voting-advice-application/issues/517), are done (phase 222): the app parses the caption file and draws the cues itself.

## Problem

The `Video` component plays one video at a time, loaded through the layout context's `VideoController.load` from each page. Wanted: a playlist, as in an earlier youth-election VAA intro, with

- callbacks that clean themselves up when the page is destroyed and wait for the player to be mounted
- playlist-level `onBeforeFirst` and `onAfterLast` callbacks, e.g. to trigger a `goto`, instead of a bare `onEnded`
- possibly the playlist position in the URL

## Solution

Add a playlist type beside the stored video field in `@openvaa/app-shared`; extend `VideoController.load` to accept a playlist and to register callbacks scoped to the calling component (`$effect` cleanup). Coordinate with the combined rich-content idea.
