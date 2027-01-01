# VoterNav

A template part that outputs the navigation menu for the Voter App for use in `Layout`.

### Dynamic component

- Accesses the `VoterContext`.

### Properties

- `onClearAnswers`: Called when the voter chooses to clear their answers, for the page to clear them or to ask first.
- Any valid properties of a `Navigation` component.

### Settings

- `bookmarks.enabled`: Affects whether the bookmarks item is shown.
- `elections.disallowSelection`: Affects whether the select elections item is shown.
- `elections.startFromConstituencyGroup`: Affects the order of the items shown and under which conditions they are disabled.
- `entities.showAllNominations`: Affects whether the 'All nominations' route is shown.

A switch sets whether the voter's answers are saved on the device, whatever `answerSaving.prompt` is, and keeps the menu open.

The Contact support item opens the support dialog, and is shown while the root layout's dialog is mounted.

### Usage

```tsx
<VoterNav onClearAnswers={() => resetVoterData()}>
  <NavItem href={getRoute.current('Home')} icon="home" text={t('common.home')} />
</VoterNav>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/navigation/voter/VoterNav.type.ts)
