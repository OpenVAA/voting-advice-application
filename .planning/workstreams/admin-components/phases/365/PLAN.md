# Phase 365: Your settings, and the account with several projects

Status: built 2027-01-01. Source: spike 058, `README.md` § Added views, and `BUILD-OUTLINE.md` step 6.

## Built

1. Database (migration 00118): `delete_own_account` refuses only the last administrator: of the deployment, of an account, or of a project whose account has none. An administrator who is not the last can delete their own account; candidates and parties as before.
2. `UserSettings` (`lib/dynamic-components/userSettings`): the address, the mail language, the password (the second factor first when the data says so) and the deletion, for both apps. The Contestant App's settings page is a wrapper that adds its pending-address panel; its test ids are unchanged.
3. Admin's Your settings (`/your-settings`, `ROUTE.AdminAppUserSettings`, served without a project): `UserSettings` with the admin texts (`adminApp.userSettings`, seven languages) and `SecondFactorSettings` (`lib/admin/account/components`) as its two-step section, `#two-step`. `/second-factor` redirects there. Last item of the menu; Home's link below the groups leads to it. Analytics event `adminAccount_deleted`.
4. Project chooser (`ProjectChooser`, same directory): at the top of the menu for a caller with more than one project, with a search field from eight projects on. The protected load answers `projectChoices` always; a downstream's `ProjectSelection` still stands in the chooser's place.

## Left, my choice

- The account's own page and the service administrator's home stay downstream: they show customers, limits and plans, which upstream does not have. The SaaS part restyles its `overview`, `customer`, `people` and `plans` pages with this round's kit, and may drop its own `ProjectSelection` for the chooser.
- No name field: no name is stored for an administrator. Passkeys are not built. The Contestant App's two-step sign-in belongs to the sign-in-protection work, which places its control in `UserSettings`' `sections`.
- No list of projects as a page of its own upstream: the chooser lists them.

## Checks

- pgTAP: whole suite 6,659 passed (151 files), with `99zr-delete-own-admin-account` (9); schema equivalence EQUAL; migrations frozen guard passes.
- Unit: the Contestant settings page's 31 tests pass unchanged on the shared component; new tests of the Admin page (6), the redirect (2), the chooser (4) and the menu.
- Browser: see the run names in STATE.md.
