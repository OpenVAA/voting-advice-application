# ActAsBanner

The banner an administrator sees on every page of an entity they act as: whose data they edit, the lock that holds for the entity's own users, where names and confirmation are edited, and the link back to the entity's page in the Admin App.

The lock is read from `actAs.contestantLock`, never from the context's effective locks, which are lifted while an administrator acts as the entity. The banner offers no logout and changes no top-bar setting: Exit keeps the administrator's session, and when the Admin App is on another host the banner says so, because signing out there does not end the session here.

Render it only while `contestantCtx.actAs` is set.

### Dynamic component

Accesses `ContestantContext`.

### Properties

- Any valid attributes of a `<section>` element.

### Accessibility

- A `section` labelled by its visible heading, so it is listed as a region. It is no alert: it states a lasting state, not an event.
- Exit is a link, at least as high as the minimum touch target.

### Usage

```tsx
{#if contestantCtx.actAs}
  <ActAsBanner />
{/if}
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/actAsBanner/ActAsBanner.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/actAsBanner/ActAsBanner.svelte)
- Types: [apps/frontend/src/lib/contestant/components/actAsBanner/ActAsBanner.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/actAsBanner/ActAsBanner.type.ts)
