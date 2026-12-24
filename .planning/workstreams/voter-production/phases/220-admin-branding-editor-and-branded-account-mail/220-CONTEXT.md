# Phase 220: Admin Branding Editor and Branded Account Mail - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning

<domain>
## Phase Boundary

A new Admin App page lets a holder of the project's admin grant edit the project's branding: colours with a live contrast check, fonts, light and dark logos, favicon and images. The `account-access` mails carry the project's logo and primary colour. BRAND-05 and BRAND-06. It builds on Phase 219's stored shape and validation. Contestant-production Phase 203 has already landed `account_access_mail_settings` and app-name overrides in these mails, so this phase extends that work rather than duplicating it.

</domain>

<decisions>
## Implementation Decisions

### Colour editor
- **D-01:** The main form has the six brand inputs and the `tint` per scheme. The dark inputs are optional: left empty, they are derived (217 D-08), and the form says so. Per-variable `overrides` sit in a collapsed **Advanced** section.
- **D-02:** A live swatch grid shows every pair of the 217 contrast table, with its ratio, in both schemes. It uses the same `checkThemeContrast` from app-shared that the write path uses, never a second implementation. **Save is disabled while any pair fails**, and the failing pairs are named. The grid must itself meet AA and be keyboard- and screen-reader-usable: a ratio and pass/fail as text, not colour alone.
- **D-03:** There is no embedded voter-page preview (deferred).

### Save model
- **D-04:** Saving makes the branding live; there is no draft or publish. Voters see the change on their next load. Each group (colours, fonts, images) has a **Reset to default** that removes the group from the customization, so the static theme and assets apply again.
- **D-05:** Authorisation: only the project's admin grant can save, through the editor or by calling the write path directly (SC3). The write goes through the same app-side validation as 219 D-01, and RLS refuses others. Add a negative test for the direct path (pgTAP or E2E, planner's choice).

### Uploads
- **D-06:** PNG, JPEG and WebP are accepted for every image slot. **SVG is accepted for the logos and the favicon only**, sanitised on upload: scripts, event handlers, `foreignObject` and external references are stripped (or rejected). Fonts follow 219 D-03/D-04 (woff2 with 400 + 700, or the opt-in stylesheet URL). A replaced or reset file is deleted from `public-assets`. Size limits are Claude's discretion.

### Branded mail (BRAND-06)
- **D-07:** The account-access mails, sign-in and recovery links, show the project's **light logo** by its public `public-assets` URL, with `alt` set to the app name, and render the link as a button in the light `primary` with its derived content colour. The rest stays plain, and the text part is unchanged. With no branding, the mails look as they do today.
- **D-08:** `account_access_mail_settings` is extended through a **new appended migration** (`00027_…` or the next free number after a restack) to return the theme's light inputs and the logo path as well. The Edge Function derives the content colour with the same `deriveTheme` logic, through `functions/_shared/` or a Deno-importable app-shared build; the planner checks which works under the Deno typecheck spike findings (037–040). SVG logos may not render in some mail clients, so the mail prefers a raster logo, falling back to text when the only logo is an SVG (planner to confirm with research).
- **D-09:** Proof: Mailpit shows a branded sign-in mail and a branded recovery mail in every supported locale, for a branded project, and an unbranded project's mail stays unchanged.

### Post-research decisions (user, 2026-12-15)
- **D-10:** "The project's admin grant" (SC3, D-05) means every holder of `project.edit_app_settings`: project admins **and** project editors, the users the `app_settings` RLS policies, the Storage `<project>/project/...` policies and the Admin App's `ADMIN_GRANTS` already admit. No migration changes those policies. Negative tests cover a user without that permission (for example a candidate, or a user with no project grant).
- **D-11:** If the stored settings row already holds an invalid member unrelated to branding (written by bulk import or by hand), the editor refuses to save and names the invalid member; it never writes an invalid row back.
- **D-12:** Poster `alt` text becomes translatable (a localized string per supported locale). The stored shape changes accordingly; the read side, the dev-seed writer, templates and the docs follow. The editor offers an alt field per locale.
- **D-13 (Claude's discretion, from research):** The Edge Function reads the browser-facing Storage origin from a new env var `PUBLIC_ASSETS_URL`, with no fallback (the `assert:edge-env-defaults` guard), declared in `functions/.env.example`, the E2E wrapper's edge env and Terraform `function-secrets.tf`. Branded mail HTML lives in a new `_shared/mailBranding.ts` with a narrow hook into `render()`, to keep the restack onto `akita-ship-wip` small.

### Claude's Discretion
- The page route and layout in the Admin App, the colour input control, upload size limits, the SVG sanitiser (library or allow-list), and the shape of the mail HTML.

</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 220; `REQUIREMENTS.md` BRAND-05 and BRAND-06
- `.planning/workstreams/voter-production/phases/217-theme-derivation-foundation/217-CONTEXT.md`, `217-PALETTE.md`, and the `checkThemeContrast`/`deriveTheme` sources in `packages/app-shared/src/settings/theme/`
- `.planning/workstreams/voter-production/phases/219-runtime-per-project-branding/219-CONTEXT.md`: the stored shape, validation, fonts, dark assets
- `.planning/workstreams/contestant-production/ROADMAP.md` § Phase 203, plus its phase dir: the existing branded-mail work (app name, overrides, `account_access_mail_settings`)
- `apps/supabase/supabase/schema/502-email-helpers.sql` (`account_access_mail_settings`); `apps/supabase/supabase/functions/_shared/mailTemplates.ts`; `apps/supabase/supabase/functions/account-access/`
- `.claude/skills/spike-findings-voting-advice-application-gsd/` (Deno Edge Function typecheck, `_shared/`)
- `Skill("database")` for the migration and RLS

</canonical_refs>

<code_context>
## Existing Code Insights

- The Admin App protected routes are under `apps/frontend/src/routes/admin/(protected)/`; there is no settings or customization page yet.
- `mailTemplates.ts` already builds a text part and an HTML-escaped html part per locale, with `lang`; the branded html extends it.

</code_context>

<specifics>
## Specific Ideas

None beyond the decisions.

</specifics>

<deferred>
## Deferred Ideas

- A live preview of voter pages inside the editor.
- Draft/publish of branding.
- An inline (CID) mail logo.

</deferred>

---

*Phase: 220-admin-branding-editor-and-branded-account-mail*
*Context gathered: 2026-12-12*
