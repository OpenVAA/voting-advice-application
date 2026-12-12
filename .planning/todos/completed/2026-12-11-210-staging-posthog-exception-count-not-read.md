---
created: 2026-12-11
title: "The rehearsal's client error was not counted in PostHog: read the $exception count of probe-210-xmdoiypmuatv"
area: deployment
severity: major
requirement: OPS-04
tags: [deployment, analytics, posthog, staging, launch]
keywords: [ops-04, exception-count, posthog-read, client-error, probe, phase-210]
source: "Phase 210 sitting, rehearsal step 3 (record line PH_EXCEPTION_EVENTS=not-read reason=no-key)"
files:
  - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
  - infra/scripts/posthog-read.sh
resolved: "2026-12-11, phase 210 (plan 210-09): PH_EXCEPTION_EVENTS=1 for probe-210-xmdoiypmuatv, read by the orchestrator with the sitting script's part exception-count; evidence/210-session.md § Part 4"
---

# The rehearsal's client error was not counted in PostHog

## Problem

On 2026-12-11 the staging rehearsal posted one client error record with the build `probe-210-xmdoiypmuatv`
(`CLIENT_ERROR_POST=204`), and CloudWatch held it once (`CW_CLIENT_ERRORS=1`). The PostHog half was not read:
`PH_EXCEPTION_EVENTS=not-read reason=no-key` (no personal API key was available to the sitting). Staging forwards
analytics to PostHog, so OPS-04's success criterion 2 asks for the record as an `$exception` event too, and no
PostHog has yet answered the `exception-count` question (210-02's note).

## What to do

With a personal API key in the shell only:

```bash
POSTHOG_PERSONAL_API_KEY=... infra/scripts/posthog-read.sh --project <staging digits> \
  --mode exception-count --probe probe-210-xmdoiypmuatv \
  --since 2026-12-11T06:49:00Z --until 2026-12-11T07:30:00Z
```

Expected: `ph_exception_events=1`. If it reads 0, check the project's SQL editor
(`SELECT count() FROM events WHERE event = '$exception' AND properties.clientBuild = 'probe-210-xmdoiypmuatv'`)
before concluding the event did not arrive. Record the line with its date in the evidence file above, and set
OPS-04 Complete if this was the item that remained (operator decision 210-07-B).
