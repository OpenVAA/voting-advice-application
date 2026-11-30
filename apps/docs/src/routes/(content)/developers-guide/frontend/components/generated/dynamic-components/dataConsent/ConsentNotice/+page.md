# ConsentNotice

Render the sentences of a privacy notice, built by `buildConsentPrompt` or `buildPrivacySections` from the live configuration.

Every sentence is rendered as text with its parameters, never as markup: the parameters carry the controller's name and contact from the deployment's environment.

### Dynamic component

Accesses `AppContext` for the translations.

### Properties

- `parts`: The sentences of a consent prompt, each rendered as one paragraph.
- `sections`: The sections of a privacy page, each rendered as a heading followed by its sentences. Rendered after `parts`.
- `headingLevel`: The level of the section headings. Default: `2`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<ConsentNotice parts={buildConsentPrompt(config)?.slice(1)} />
<ConsentNotice sections={buildPrivacySections(config)} headingLevel={3} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.type.ts)
