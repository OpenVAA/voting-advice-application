# AppLogo

A template part that is used to show the application's logo.

The logo is the backend's publisher logo when one is set, otherwise `staticSettings.publisherLogo` (set by an instance overlay), otherwise the OpenVAA logo. Logo files for use on a light and a dark background can be defined. When both are, the browser picks one by `prefers-color-scheme`, so the first server-rendered paint already shows the right one. Without a dark file the light one is shown in both schemes.

### Dynamic component

- Access `AppContext` to get `appCustomization`.
- Read `staticSettings` to get the static fallback `publisherLogo`.

### Properties

- `alt`: The `alt` text for the logo image. If missing, the publisher name is used; failing that, the application name for the static logo or 'OpenVAA' for the OpenVAA logo.
- `inverse`: If `true`, the light and dark versions of the logo will be reversed. Set to `true` if using the logo on a dark background. Default: `false`
- `size`: The size of the logo as one of the predefined sizes 'sm', 'md' or 'lg'. For arbitrary values, you can supply a `class` attribute, such as `class="h-[3.5rem]"`. Default: `'md'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<AppLogo size="lg"/>
<div class="bg-primary">
  <AppLogo inverse/>
</div>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.type.ts)
