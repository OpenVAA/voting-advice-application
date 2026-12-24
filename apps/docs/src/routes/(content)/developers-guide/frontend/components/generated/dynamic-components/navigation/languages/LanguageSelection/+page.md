# LanguageSelection

A template part that language selection options for the navigation menu if these are available.

### Dynamic component

- Offers the app context's `locales`, the project's offered locales, each linking to the current page in that locale by the project's routing (`#lib/i18n/routing.ts`): the project's default locale is served without a prefix. Each item reloads the document.

### Usage

```tsx
<LanguageSelection />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/navigation/languages/LanguageSelection.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/navigation/languages/LanguageSelection.svelte)
