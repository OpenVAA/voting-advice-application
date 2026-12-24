# DataConsentInfoButton

Show a button that opens a modal describing the data the app collects.

### Dynamic component

Accesses `AppContext` for the translations and `research`. The modal shows `common.privacy.dataCollection.content`, or `common.privacy.dataCollection.contentTracked` while the tab holds a research tracking id, and `privacy.dataCollection.info`. None of them names an analytics provider.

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
