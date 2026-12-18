<!--
@component The view shown in place of a page when the data of the signed-in user could not be read: the error message, a sentence saying that the user is still signed in, a button that tries again, the support block, which opens the support form with the read-failure code, and logout. Trying again reruns every load of the page, and the user stays signed in throughout.

While an administrator acts as the entity the view offers no logout: the session is the administrator's, and the act-as banner's Exit is the way out.

The view shows nothing of the failure itself: the load that met it logs it. It builds no route into the pages of an entity, so it can be rendered on a page whose URL names none.

### Dynamic component

Accesses `ContestantContext`.

### Properties

- `title`: The error message the view is headed with. Default: `t('error.default')`
- Any valid attributes of a `<div>` element.

### Accessibility

- While the loads rerun, the Try again button shows that it is loading and cannot be pressed again. When the rerun ends with the view still shown, focus is given back to the button if it was lost.

### Usage

```tsx
<ReadFailure />
<ReadFailure class="bg-base-300" />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { contestantLogoutWarning } from '#contestant/utils/logoutWarning.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { refreshAll } from '$app/navigation';
  import type { ReadFailureProps } from './ReadFailure.type';

  let { title, ...restProps }: ReadFailureProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Only the stable `t` is read from the context; the support block and logout read the reactive accessors themselves.
  const contestantCtx = getContestantContext();
  const { logout, t } = contestantCtx;
  // Read inside the derived, so the warning follows the context's accessors.
  const logoutWarning = $derived(contestantLogoutWarning(contestantCtx));

  ////////////////////////////////////////////////////////////////////
  // Try again
  ////////////////////////////////////////////////////////////////////

  /** Whether a rerun of the loads is in flight. */
  let retrying = $state(false);

  /** Rerun every load of the page. A rerun that fails is logged, and the view stays usable. */
  async function tryAgain(): Promise<void> {
    if (retrying) return;
    const focused = document.activeElement;
    retrying = true;
    try {
      await refreshAll();
    } catch (error) {
      log.error('Failed to rerun the loads after a read failure', { err: error });
    } finally {
      retrying = false;
    }
    await tick();
    if (focused instanceof HTMLElement && focused.isConnected && document.activeElement === document.body)
      focused.focus();
  }
</script>

<div
  data-testid="contestant-read-failure"
  {...concatClass(restProps, 'gap-lg pb-safelgb pl-safelgl pr-safelgr flex h-full w-full flex-col items-center')}>
  <ErrorMessage message={title} class="h-auto" />
  <p class="text-center">{t('contestantApp.error.readFailed.content')}</p>
  <Button
    onclick={tryAgain}
    loading={retrying}
    variant="main"
    icon={null}
    text={t('contestantApp.error.readFailed.tryAgain')}
    data-testid="contestant-read-failure-try-again" />
  <ContactSupport action="email" failure="read-failure" variant="normal" />
  {#if !contestantCtx.actAs}
    <LogoutButton {logout} warning={logoutWarning} data-testid="contestant-read-failure-logout" />
  {/if}
</div>
