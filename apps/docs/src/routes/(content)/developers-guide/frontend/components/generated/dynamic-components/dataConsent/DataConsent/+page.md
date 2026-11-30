# DataConsent

Show the two choices of data collection consent, agree and decline, as two buttons of equal prominence, and possibly a description.

### Dynamic component

Accesses `AppContext` to set and read `userPreferences`. The choice shown and changed is the one of `app` when it is given, otherwise of the app the current route belongs to (`consentPreferenceKey`): each of the three apps keeps its own, `dataCollection` in the voter app, `contestantConsent` in the Contestant App and `adminConsent` in the Admin App, and none reads another's. With no `app` on a route outside the three apps there is no choice, and the component renders nothing. Whether the component is offered at all is decided by the page that renders it.

Agree and decline are the same kind of button, side by side or stacked in one grid, agree first: neither choice is drawn with more weight. The button of the current choice is disabled and marked with a check, so a grant is withdrawn with one click on decline.

### Properties

- `app`: The app whose choice is shown and changed. Default: the app of the current route.
- `description`: Whether and how to show the data consent description. Default: `'modal'`
  - `'none'`: Don't show the description.
  - `'inline'`: State the current choice (`privacy.notice.choice.current.*`) above the buttons.
  - `'modal'`: Show a button that opens the notice of the current app in a modal.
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
