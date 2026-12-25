# Phase 288 context: Translation overrides

**Goal:** an admin rewords any text of the application in any project language. Requirements TRANS-01 to TRANS-04. Approved by the operator (decision card, 2026-12-24), on the same branch, with no pull request and nothing deployed.

## Decisions
- **D-01 The catalogue is a server-only virtual module** built from the message files Paraglide compiles and the account mails' sentences. A client import fails the build; a page gets only the texts it shows.
- **D-02 Texts are written as ICU messages,** which the runtime already formats. Inlang variants are converted at build time.
- **D-03 Only what differs from the shipped text is stored,** so a later change of a shipped text reaches the project.
- **D-04 One set of rules** (`textRules.ts`) for the form, the import and the server. The database checks the shape and the permission only.
- **D-05 A save is guarded by the texts it was made against,** key by key, so two admins on different texts both keep their change.
- **D-06 An override counts only in its own language.** Before, a text reworded in one language replaced the others' texts too.
- **D-07 A sheet's empty cell changes nothing,** as in every other import; `#CLEAR` returns to the shipped text.
