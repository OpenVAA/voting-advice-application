---
phase: 220-admin-branding-editor-and-branded-account-mail
verified: 2026-12-16T11:45:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
---

# Phase 220 Verification

| # | Success criterion | Status | Evidence |
|---|-------------------|--------|----------|
| 1 | Colours edited with a live contrast check in both schemes; a failing palette is not saved | VERIFIED | `ContrastCheck`/`ColourForm` over `evaluateTheme` (220-01, 220-09); server refuses a failing theme (220-08); `perm-branding-editor` colour tests; screenshot of the refusal reviewed |
| 2 | Fonts, light/dark logos, favicon and images uploaded and replaced; Voter App shows them on next load | VERIFIED | `FontForm`, `ImageSlot` on the shared image `Input` (220-10, 220-13); `perm-branding-editor` "uploaded logos, favicons and posters are shown on the next load, and a replaced logo is deleted" and the font tests |
| 3 | No save without the grant, through the editor or the write path | VERIFIED | `requireBrandingEditor` (220-08); pgTAP 78 refuses `app_settings` and Storage writes by non-holders (220-02); E2E refused non-holder writes (403) (220-11) |
| 4 | Sign-in and recovery mails carry logo and colours in every locale, in Mailpit | VERIFIED | `_shared/mailBranding.ts` (220-05); `perm-branding-mail` 9 tests en/fi/sv (220-12); mail screenshot reviewed |

Requirements BRAND-05, BRAND-06: satisfied. Human review: Kalle's two comments (shared image Input, multilingual alt Input) applied in 220-13. Full run `220-full-3` green 1085/1085 at 2657c36ff; unit and pgTAP green.
