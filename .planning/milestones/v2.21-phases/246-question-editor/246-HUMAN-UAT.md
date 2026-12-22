---
status: partial
phase: 246-question-editor
source: [246-VERIFICATION.md]
started: 2026-12-15T09:40:00Z
updated: 2026-12-15T09:40:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Native-speaker review of the editor catalogue
Review the 127 editor keys per locale in apps/frontend/messages/{fi,sv,da,et,fr,lb}/adminApp.questions.json.
expected: Each string reads naturally and says the same as the en source, notably editor.refused.*, editor.confirm.*, editor.changes.*, editor.leave.* and editor.translations.missing
result: [pending]

### 2. Walk through the editor on an answered question
Open an answered ordinal question in the editor. Relabel a choice, change the type, change the scope, then Save. Also edit the question in a second tab to trigger a conflict, and navigate away with unsaved changes.
expected: The confirmation dialog reads clearly, names the candidate and party counts and lists each change in plain words. The conflict banner and the Reload question / Save question again flow are understandable. Both the leave dialog and the browser's own unload prompt appear.
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
