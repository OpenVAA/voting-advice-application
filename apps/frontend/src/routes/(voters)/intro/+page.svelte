<!--@component

# Intro page

Shown after the front page in the voter app. Displays a list of the steps the voter will need to take. The list is constructed based on the data and settings.

### Settings

- `elections.disallowSelection`: Affects whether the select elections step is shown.
- `elections.startFromConstituencyGroup`: Affects the order of the steps shown and the continue button’s behavior.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { usesSingleConstituencyGroup } from '#lib/routes/index.ts';

  // Destructuring the reactive context getters (electionsSelectable, constituenciesSelectable) captures the initial empty/false snapshot. Read via `voterCtx.X` instead. Stable functions (getRoute, t) remain destructured.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  // appSettings is a reactive accessor — read via voterCtx.X, never destructure.
  const appSettings = $derived(voterCtx.appSettings);
  // Whether the constituency is selected before the elections: `startFromConstituencyGroup` names a group the data root holds.
  const constituencyFirst = $derived(
    !!usesSingleConstituencyGroup({ appSettings, constituencyGroups: voterCtx.dataRoot.constituencyGroups })
  );
</script>

<MainContent title={t('dynamic.intro.title')} data-testid="voter-intro">
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.intro.heroEmoji')} />
    </figure>
  {/snippet}

  <p class="text-center">
    {t('dynamic.intro.ingress')}
  </p>
  <!-- The steps depend on the elections the data root holds, which a server render has not yet received. -->
  {#if voterCtx.dataRoot.elections.length > 0}
    <ol class="list-circled w-fit" data-testid="voter-intro-steps">
      <!-- Elections are selected either before or after constituencies depending on `startFromConstituencyGroup` -->
      {#if voterCtx.electionsSelectable && !constituencyFirst}
        <li>{t('dynamic.intro.list.elections')}</li>
      {/if}
      {#if voterCtx.constituenciesSelectable}
        <li>{t('dynamic.intro.list.constituencies')}</li>
      {/if}
      {#if voterCtx.electionsSelectable && constituencyFirst}
        <li>{t('dynamic.intro.list.elections')}</li>
      {/if}
      <li>{t('dynamic.intro.list.opinions')}</li>
      <li>{t('dynamic.intro.list.results')}</li>
      <li>{t('dynamic.intro.list.details')}</li>
    </ol>
  {/if}

  {#snippet primaryActions()}
    <Button
      href={constituencyFirst ? getRoute.current('Constituencies') : getRoute.current('Elections')}
      variant="main"
      icon="next"
      text={t('dynamic.intro.continue')}
      data-testid="voter-intro-start" />
  {/snippet}
</MainContent>
