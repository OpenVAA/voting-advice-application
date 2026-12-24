<!--@component

# Admin top-bar actions

The Admin App's actions in the header: Log out, feedback, help, return and cancel. Each follows the page's top-bar settings. Log out is shown to a signed-in user, read from the session the app's outermost load provides; the Admin App's sign-out goes to its login itself.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `AdminContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <AdminTopBarActions />
  {/snippet}
</Layout>
```
-->

<script lang="ts">
  import { getAdminContext } from '#lib/contexts/admin/getAdminContext.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { page } from '$app/state';
  import CancelAction from './CancelAction.svelte';
  import FeedbackAction from './FeedbackAction.svelte';
  import HelpAction from './HelpAction.svelte';
  import ReturnAction from './ReturnAction.svelte';

  // `getRoute` is a stable rune handle; read `.current` directly.
  const adminCtx = getAdminContext();
  const { getRoute } = adminCtx;
  const { topBarSettings } = getLayoutContext();
</script>

{#if topBarSettings.current.actions.logout === 'show' && page.data.session}
  <LogoutButton logout={adminCtx.logout} variant="icon" data-testid="header-logout" />
{/if}
<FeedbackAction />
<HelpAction />
<ReturnAction home={getRoute.current('AdminAppHome')} />
<CancelAction />
