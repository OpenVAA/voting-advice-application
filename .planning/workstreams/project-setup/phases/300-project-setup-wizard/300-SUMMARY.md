# Phase 300: Project Setup Wizard — summary

**Status:** built and pushed, 2026-12-26; awaits the operator's review. No pull request, nothing deployed, no migration.

## What there is

- `/admin/setup`, offered on the Admin home page of an empty project: languages, elections, who is nominated, constituencies, who answers, summary. All seven languages.
- Rules shared by the browser and the server: `lib/admin/setup/projectSetup.ts`. Reading and writing: `lib/server/admin/projectSetup.ts`, over the existing settings writer and `importProject`.
- `RegistrationControl`, taken out of `SettingControl` and used by both. `hasRows` on the collection admin writer. Analytics event `adminProject_setUp`.
- Guides: Publishers' guide, developers' guide (Admin App), analytics table, `admin-kit.md`.

## Checks

- Affected unit tests: 11,761 passed, 16 skipped. `yarn lint:check` and formatting pass.
- Throwaway browser run on a local database: the four arrangements, nested from an empty project and the others by taking the setup again, with a removed election, nobody registering, and a change of default language. The voter app then goes past the elections and constituencies for a single one. Refused after a question category was added.
- axe (WCAG A and AA) on every step, light and dark, at phone width: no violations.

Not run: the full E2E suite, by the policy for a phase. The wizard's spec joins the suite when the milestone ends.

## Known limits

- The local seed holds a test candidate, so a fresh local database does not offer the wizard until that candidate is deleted (default A2).
- An election's name in a language that is taken away stays stored, unseen, as with a change in Settings.
- The texts other than English need a native reader.
