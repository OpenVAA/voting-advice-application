<!--@component
What the view controller suggests the voter does next, the most useful as the main button, then a way home.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from '../voterFlow.svelte';
  import type { TranslationKey } from '#types/index.ts';
  import type { Suggestion } from '../controller';

  const { t } = getVoterContext();
  const flow = getVoterFlow();

  const TEXT: Record<Suggestion['reason'], TranslationKey> = {
    chooseElections: 'elections.title',
    chooseConstituencies: 'constituencies.title',
    startAnswering: 'questions.title',
    continueAnswering: 'common.continue',
    seeResults: 'results.title.results',
    browseResults: 'results.title.browse',
    compareBookmarks: 'bookmarks.title'
  };
</script>

{#each flow.suggestions as { intent, reason }, i (reason)}
  <Button
    href={flow.href(intent)}
    text={t(TEXT[reason])}
    variant={i === 0 ? 'main' : undefined}
    icon={i === 0 ? 'next' : undefined} />
{/each}
<Button href={flow.href({ view: 'home' })} text={t('common.returnHome')} />
