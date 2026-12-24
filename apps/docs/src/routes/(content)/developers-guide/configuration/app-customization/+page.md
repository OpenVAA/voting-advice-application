# App customization

App customization is the publisher's own content, as opposed to settings that change how the app works:

- the publisher's name and logo
- the front-page poster images of the voter app and the Contestant app
- translation overrides
- the frequently asked questions shown in the Contestant app

## Where it is stored

Each project's customization is one JSON value in the `customization` column of its `app_settings` row (defined in [`106-app-settings.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/106-app-settings.sql)). The column defaults to an empty object, and every field in it is optional.

The stored shape is `StoredCustomizationSchema` in [`storedCustomization.schema.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/schemas/storedCustomization.schema.ts):

- `publisherName`: a localized string, an object keyed by locale.
- `publisherLogo`, `poster`, `contestantPoster`: images, stored as paths in the `public-assets` storage bucket. `publisherLogo` is the project's logo, shown in the app's header; without it the OpenVAA logo is shown.
- `translationOverrides`: an object from translation key to localized string.
- `contestantAppFAQ`: a list of `{ question, answer }` entries, each a localized string.

## How the app reads it

The Supabase data provider reads the column for the configured project, validates it against the schema and keeps only the members that pass. It then picks each localized string in the current locale and turns each image path into a public URL in the `public-assets` bucket. The result has the frontend type `AppCustomization` ([`appCustomization.type.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contexts/app/appCustomization.type.ts)).

An anonymous visitor cannot read the settings row of a project that is closed for voters. For a caller who can read no row, the provider reads the publisher's name and logo alone, through the database function `get_public_app_branding`, so the Contestant App's sign-in and registration pages show the project's logo while the project is closed.

The root layout loads the customization before anything else, because its translation overrides replace the matching built-in translations. [Translations and overrides](/developers-guide/localization/translations-and-overrides) covers the overrides.

Every message is overridable per project through `customization.translationOverrides`: the app looks a message up in the project's overrides first and in the built-in translations second, and the deployment's own message layer only changes the built-in translations. The account mails sent for a project read their texts from the same place: the sign-in, recovery and address-confirmation links that `account-access` sends, and the links an administrator sends, the address-change notice and the decision notice that `contestant-admin` sends. They take the app name (`dynamic.appName`) and every override whose key starts with `accountAccess.` from the project's `translationOverrides`, through the database function `account_access_mail_settings`.

## Editing it

The Admin App's [Texts](/developers-guide/admin-app#texts) page edits the translation overrides. It has no editor for the rest of the customization: write the `customization` column of the project's `app_settings` row directly, for example in Supabase Studio, or include it in an `app_settings` row loaded through [data import](/developers-guide/backend/data-import-and-deletion). Upload the images to the `public-assets` bucket and store their paths.

## Adding a customization option

1. Add the field to `StoredCustomizationSchema` in `@openvaa/app-shared`.
2. Add the field to `AppCustomization` in the frontend.
3. Derive the application value from the stored one in the Supabase data provider's `_getAppCustomization` (for example, localize a string or turn a path into a URL).
