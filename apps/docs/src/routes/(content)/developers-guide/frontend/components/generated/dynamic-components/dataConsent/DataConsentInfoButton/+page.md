# DataConsentInfoButton

Show a button that opens a modal with the privacy notice of the current app.

### Dynamic component

Accesses `AppContext` for the translations, the analytics policy and the survey settings. The modal shows the consent prompt of the app the current route belongs to (`buildConsentPrompt`), or that app's privacy sections (`buildPrivacySections`) when no prompt applies, both built from the live configuration.

### Properties

- Any valid properties of a `<Button>` component.

### Usage

```tsx
<DataConsentInfoButton/>
<DataConsentInfoButton class="!inline"/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.type.ts)
