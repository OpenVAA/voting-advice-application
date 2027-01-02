<!--@component
Says that the selection has no questions to answer, and leads to what can be done instead.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const { flow, getRoute, t } = getVoterContext();
</script>

<MainContent title={t('error.noQuestions')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.error.heroEmoji')} />
    </figure>
  {/snippet}

  {#snippet primaryActions()}
    <Button href={flow.href({ view: 'results' })} text={t('results.title.browse')} variant="main" icon="next" />
    <Button href={getRoute.current('Home')} text={t('common.returnHome')} />
  {/snippet}
</MainContent>
