<!--@component

# Voter top-bar actions

The Voter App's actions in the header: the video transcript toggle, feedback, share, help, the links to the bookmarks and the results, return and cancel. Each follows the page's top-bar settings.

### Dynamic component

Accesses `AppContext`, `LayoutContext` and `VoterContext`.

### Usage

```tsx
<Layout {menuId}>
  {#snippet actions()}
    <VoterTopBarActions />
  {/snippet}
</Layout>
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import BookmarksAction from './BookmarksAction.svelte';
  import CancelAction from './CancelAction.svelte';
  import FeedbackAction from './FeedbackAction.svelte';
  import HelpAction from './HelpAction.svelte';
  import ReturnAction from './ReturnAction.svelte';
  import ShareAction from './ShareAction.svelte';
  import VideoTranscriptAction from './VideoTranscriptAction.svelte';

  // `resultsAvailable` is a reactive accessor: read it through `voterCtx`, never destructure it.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  const { topBarSettings } = getLayoutContext();
</script>

<VideoTranscriptAction />
<FeedbackAction />
<ShareAction />
<HelpAction />
<BookmarksAction />
{#if topBarSettings.current.actions.results !== 'hide'}
  <Button
    href={voterCtx.flow.href({ view: 'results' })}
    disabled={topBarSettings.current.actions.results === 'show' && !voterCtx.resultsAvailable}
    variant="responsive-icon"
    icon="results"
    text={t('results.title.results')}
    data-testid="voter-banner-results" />
{/if}
<ReturnAction home={getRoute.current('Home')} />
<CancelAction />
