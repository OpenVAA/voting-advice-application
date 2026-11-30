# DataConsentPopup

A modal dialog that asks for an app's consent to collect usage data. It opens as it mounts, and the page under it is inert while it is open.

Its title and body are the prompt of its app built from the live configuration (`buildConsentPrompt`). The voter prompt asks explicit consent to collect the voter's answers for research: what is collected and that it reveals political opinions, the one research purpose, the legal basis, how events are joined, the controller, the processor, the retention period, and how to refuse and withdraw. The Admin App's prompt asks consent for the usage data of the Admin App alone, with the same facts and no political-opinion text. The consent control below it offers agree and decline with equal prominence, and records the choice as the choice of `app`, whatever the current route.

Choosing in the consent control records that choice and closes the dialog. Closing it without a choice, by Escape, its close button, a click on the backdrop or a close the platform makes, is a decline: it is recorded exactly as the decline button records it.

The dialog asks only while the current route belongs to `app`. When a navigation leaves that app, or the dialog mounts on a route outside it, it closes and records nothing, so a prompt of one app is never answered on another app's page.

### Dynamic component

Accesses `AppContext` for the translations, `setDataConsent`, the analytics policy and the survey settings.

### Properties

- `app`: The app whose consent the dialog asks, which picks its prompt and its test id, `` `${app}-consent-prompt` ``. Default: `'voter'`.
- Any valid properties of a `<Modal>` component.

### Callbacks

- `onClose`: Callback for when the dialog closes, after a decline without a choice has been recorded, and also when it closes because the route left `app`.

### Usage

```tsx
<DataConsentPopup/>
<DataConsentPopup app="admin"/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.type.ts)
