# UsageDataOptIn

A checkbox by which a contestant agrees that usage data about their use of the Contestant App is collected, with the Contestant App's notice above it. Ticked means consent.

The notice is the Contestant App's consent prompt built from the live configuration (`buildConsentPrompt`): the usage data, its purpose, the legal basis, the controller, the processor, the retention period, refusal, withdrawal and that the choice applies to this browser only. It describes the box through `aria-describedby`. Without the notice facts nothing is rendered, so consent is never asked without the notice.

The box is unticked unless this browser already holds a grant made in the Contestant App (`contestantConsent`). Ticking it writes `granted` and unticking it writes `denied` through `setDataConsent`, which on a Contestant App route writes the Contestant App's own choice; the voter app's and the Admin App's choices are never touched. Leaving it alone writes nothing. Whether the component is offered at all is decided by its caller.

### Dynamic component

Accesses `AppContext`: `userPreferences`, `analyticsPolicy`, `appSettings` and `setDataConsent`.

### Properties

- Any valid attributes of a `<div>` element

### Usage

```tsx
<UsageDataOptIn />
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte)
- Types: [apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.type.ts)
