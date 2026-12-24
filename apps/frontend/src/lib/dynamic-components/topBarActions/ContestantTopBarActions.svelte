<!--@component

# Contestant top-bar actions

The Contestant App's actions in the header: the video transcript toggle, Log out, feedback, help, return and cancel. Each follows the page's top-bar settings. Log out is shown to a signed-in user, read from the session the app's outermost load provides, and warns of what is left undone before it signs out.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `ContestantContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <ContestantTopBarActions />
  {/snippet}
</Layout>
```
-->

<script lang="ts">
  import { contestantLogoutWarning } from '#contestant/utils/logoutWarning.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { page } from '$app/state';
  import CancelAction from './CancelAction.svelte';
  import FeedbackAction from './FeedbackAction.svelte';
  import HelpAction from './HelpAction.svelte';
  import ReturnAction from './ReturnAction.svelte';
  import VideoTranscriptAction from './VideoTranscriptAction.svelte';

  // `homeRoute` and the accessors the warning reads are reactive: read them through `contestantCtx`, never destructure them.
  const contestantCtx = getContestantContext();
  const logoutWarning = $derived(contestantLogoutWarning(contestantCtx));
  const { topBarSettings } = getLayoutContext();
</script>

<VideoTranscriptAction />
{#if topBarSettings.current.actions.logout === 'show' && page.data.session}
  <LogoutButton logout={contestantCtx.logout} warning={logoutWarning} variant="icon" data-testid="header-logout" />
{/if}
<FeedbackAction />
<HelpAction />
<ReturnAction home={contestantCtx.homeRoute} />
<CancelAction />
