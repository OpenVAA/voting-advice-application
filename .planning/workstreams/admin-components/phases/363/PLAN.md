# Phase 363: the project's settings on one page

Status: built 2027-01-01. Source: spike 058, `README.md` § The project's settings, and `BUILD-OUTLINE.md` step 4.

## Built

1. Database (migration 00116): `admin_save_settings` calls `admin_save_project_settings` and `admin_save_app_settings` in one transaction, so a save of both kinds is made whole or not at all. Not a program's request kind.
2. Writer `saveSettingsTogether`; server `loadAllSettings` and `saveSettingsGroups` (`lib/server/admin/settingsPages.ts`); Command `saveSettingsGroups` (not a program tool). `saveSettings` stays for one group, the one a program previews. `loadSettings` and `loadSettingsGroup` are gone.
3. `SettingsForm` holds every group the user may edit: groups fold (`FoldSection`, new in the kit); `findSettings` (`lib/admin/settings/settingsSearch.ts`) takes the start of any word of name, hint, group and choices, without case or accents, and says which choice found a setting; "Changed" leaves the settings that had another value than the default when pressed; Expand all or Collapse all; the save panel names the unsaved settings (`EditorForm` got `note`); a group with an error is open; `?group=` and a setting's id after `#` open a group; the page keeps the search and the opened groups over a save.
4. `/settings/[group]` redirects to `/settings?group=`.

## Left, my choice

- The controls are still `FormField`, `Picker` and the like. Moving every setting's control to the shared `Input` (and the default language into the list of languages) comes with phase 364, which builds `LanguagesField` for the setup steps.
- A user without one of the two rights does not see its groups, as before, in place of seeing them read only.

## Checks

- pgTAP `99h-admin-settings` 28 passed; schema equivalence EQUAL; migrations frozen guard passes.
- Unit: `src/lib/admin src/lib/server src/lib/commands src/routes/admin src/lib/api` 6,645 passed; svelte-check 0 errors, 0 warnings.
- Browser: `admin-project-setup` 16 passed (two administrators saving at once included); pictures on desktop and phone.
- `admin-a11y-scan` 42 passed, and its settings pages again after the groups became `FoldSection`s (6 passed); `yarn lint:check` passes.
- Not run: `perm-access-disable` and `perm-closed-project`, which open the settings through the fixture's `openGroup`. Their dependency chain is 701 tests and ran past the 45-minute limit of a background command here, so they wait for the milestone's full suite. `admin-project-setup` covers the same fixture calls.
