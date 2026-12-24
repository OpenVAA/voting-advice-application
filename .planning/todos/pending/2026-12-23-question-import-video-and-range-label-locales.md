---
created: 2026-12-23T00:00:00.000Z
title: The question import does not check video content or the locales of range labels
area: packages/app-shared
severity: minor
source: phase 229 (workstream voter-production)
files:
  - packages/app-shared/src/data/interchange/parseQuestionInterchange.ts
  - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
  - packages/app-shared/src/data/schemas/storedVideo.schema.ts
tags: [admin, app-shared, import, validation, i18n]
keywords: [custom_data, video, rangeLabels, unservedLocales, invalid_locale, StoredVideoFieldSchema]
---

## Problem

Two members of a question's `custom_data` pass the Admin App's question import without the checks their neighbours get. Checked with `parseQuestionImportJson` for a project that serves English and Finnish:

- **`video`** is not validated. `{ "video": { "sources": 42 } }` is accepted with no issue. The voter app refuses the stored value and shows no video, so the administrator learns of the mistake only by looking.
- **`rangeLabels`** is not read as localized text, because `LOCALIZED_CUSTOM_DATA_KEYS` holds only `infoSections`, `terms` and `arguments`. A label in Swedish gives no `unservedLocales` notice, and one in a made-up locale is not refused with `invalid_locale`; both are stored as they are. The same text under `terms` gets both answers.

Neither breaks the voter app.

## Solution

- Validate `custom_data.video` of a question and of a category with `StoredVideoFieldSchema`, as the dev-seed writer does, and report each problem at its path.
- Treat `rangeLabels.top` and `rangeLabels.bottom` as localized values. They lie one level deeper than the other localized records, so the key list alone does not cover them. The export and the restoring of unserved text (`fromStoredRows.ts`, `unservedText.ts`) read the same list and must follow.
