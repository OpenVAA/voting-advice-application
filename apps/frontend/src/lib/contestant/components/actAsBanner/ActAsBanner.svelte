<!--
@component The banner an administrator sees on every page of an entity they act as: whose data they edit, the lock that holds for the entity's own users, where names and confirmation are edited, and the link back to the entity's page in the Admin App.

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
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { userEntityDisplayName } from '#lib/contestant/utils/userEntityDisplayName.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { ContestantLock } from '#lib/auth/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ActAsBannerProps } from './ActAsBanner.type';

  let { ...restProps }: ActAsBannerProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = getContestantContext();
  const { t, getRoute } = contestantCtx;

  ////////////////////////////////////////////////////////////////////
  // What the banner says
  ////////////////////////////////////////////////////////////////////

  const LOCK_MESSAGE: Record<Exclude<ContestantLock, 'open'>, TranslationKey> = {
    closed: 'contestantApp.actAs.lock.closed',
    locked: 'contestantApp.actAs.lock.locked',
    nominationsLocked: 'contestantApp.actAs.lock.nominationsLocked'
  };

  const headingId = $props.id();

  /** The entity's name, or its type while the entity could not be read. */
  const name = $derived.by(() => {
    const selected = contestantCtx.selectedEntity;
    if (selected) return userEntityDisplayName(selected, contestantCtx.dataRoot);
    const entityType = contestantCtx.actAs?.entityType;
    return entityType ? t(`common.${entityType}.singular`) : '';
  });

  const lock = $derived(contestantCtx.actAs?.contestantLock ?? 'open');

  const exitHref = $derived.by(() => {
    const actAs = contestantCtx.actAs;
    if (!actAs) return undefined;
    const { entityType, entityId, adminApp } = actAs;
    const route = { route: 'AdminAppContestant', entityType, entityId } as const;
    if (!adminApp) return getRoute.current(route);
    return `${adminApp.origin}${getRoute.current({ ...route, project: adminApp.project })}`;
  });
</script>

<section
  {...concatClass(restProps, 'bg-base-300 px-lg py-md gap-sm flex flex-col items-center text-center')}
  data-page-banner
  aria-labelledby={headingId}
  data-testid="contestant-act-as-banner">
  <h2 id={headingId} class="text-lg">{t('contestantApp.actAs.title', { name })}</h2>
  {#if lock !== 'open'}
    <p data-testid="contestant-act-as-lock" data-lock={lock}>{t(LOCK_MESSAGE[lock])}</p>
  {/if}
  <p>{t('contestantApp.actAs.names')}</p>
  {#if contestantCtx.actAs?.adminApp}
    <p data-testid="contestant-act-as-stays-signed-in">{t('contestantApp.actAs.staysSignedIn')}</p>
  {/if}
  <Button
    href={exitHref}
    text={t('contestantApp.actAs.exit')}
    icon="previous"
    class="min-h-touch w-auto"
    data-testid="contestant-act-as-exit" />
</section>
