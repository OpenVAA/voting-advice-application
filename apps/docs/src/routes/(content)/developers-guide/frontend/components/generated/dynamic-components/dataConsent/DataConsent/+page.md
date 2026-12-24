# DataConsent

Show buttons opting in or out of data collection and possibly information about data collection.

### Dynamic component

Accesses `AppContext` to read and set the consent. The choice shown and changed is the one that applies on the current route (`analyticsPolicy.current.consent`): the Contestant App's own choice on its routes, the voter app's elsewhere. A voter grant that does not cover the research tracking id the tab holds is shown as no choice, so that it can be given again. The description is `common.privacy.dataCollection.content`, or `common.privacy.dataCollection.contentTracked` while the tab holds a research tracking id (`research.holdsTrackingId`), with `privacy.dataCollection.info` as its note. It names no analytics provider. Whether the component is offered at all is decided by the page that renders it.

### Properties

- `description`: Whether and how to show the data consent description. Default: `'modal'`
  - `'none'`: Don't show the description.
  - `'inline'`: Show the consent description and the current consent status above the buttons.
  - `'modal'`: Show a button that opens the description in a modal.
- Any valid attributes of a `<div>` element.

### Callback Props

- `onChange`: Called when the user changes their data collection consent. Receives the new `consent` value.

### Usage

```tsx
<DataConsent/>
<DataConsent description="none"/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.type.ts)
