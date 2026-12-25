# Fixes that live only in the deployment-readiness branch

**Branch:** `feat/v2.18-contestant-production` (PR #920) at `9de5a6848`. `deploy-nuortenvaalikone` runs from it.
**Checked:** 2026-12-23. It holds an older v2.21, v2.22/v2.23 up to 2026-12-20 and v2.20 through Phase 224, plus the commits below, whose subjects appear in neither `akita-ship-wip`, `feat/multi-tenant-foundations` nor `feat/voter-production-readiness`. This compares subjects, not content.

**Rule for v2.24:** do not merge or copy these. Do not contradict them either, and re-read this list when a phase touches the area. Each reaches this branch when that branch merges.

| Commits | What | Phases that must mind it |
|---|---|---|
| `bd88cccc5`, `6080dabe3` | Migrations `00051_public_partner_logos`, `00052_contestant_app_nominations_member`. The validator of `contestantApp` accepts a `nominations` member | 287: the settings editor must not drop or refuse `contestantApp.nominations`. All: that branch numbers its migrations to 00052 and this base to 00048, so whichever merges second renumbers |
| `4fa66b3db` | Setting that hides the election symbol in the contestant's nomination editor | 284, 287 |
| `fa14c60a0`, `1598ae0a2` | Setting for the overall question number; the extended-info setting applies to the Contestant App | 287 |
| `a64b7c768`, `a872d2b96`, `65dbedf0f`, `2a425b676` | Per-locale images for logo and posters (`storedImage`, `storedCustomization`, `ImageSlot`) | 283 and 287: entity images stay single; `customization` writes keep unknown members |
| `467832f9d` | `Input` textareas and select-multiple labels | 280: the kit generalises or wraps `Input` |
| `39e37adbd`, `6d482c4e9` | One term per concept in every language; the Swedish app name is "valkompass" | Every phase that adds strings; 288 shows these texts |
| `06ef80932`, `21474ca4f` | Per-locale filling info on questions | 286: whole-project export of questions |
| `9de5a6848` | An address with unknown election or constituency ids restarts the selection | 282: deleting an election or constituency makes such addresses |
| `84e8eb8bd` | A dev-seed template dates its election by the seed's anchor | 282 test data |
| `fa1d5ddf3`, `dbf80e4b0`, `1b07d0b65`, `12feba906`, `10d1a7730`, `00633cf8a`, `0e103b122`, `d49028cc2`, `d96e7b4cb`, `32d94b83e`, `1617a2ca6` | Support form, partner logos, layout, tests, infra test build | None directly |

v2.20 (`feat/voter-production-readiness`, all 13 phases complete 2026-12-23, not merged) also matters: its Branding page and nav entry, `matching`, `questions` and `results` settings, and migrations 00038–00040. A trial merge of it with this base conflicts in, among others, `supabaseAdminWriter.ts`, `route.ts`, `bodySizeHandle.ts` and the settings docs.
