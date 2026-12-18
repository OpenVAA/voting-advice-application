<!--@component

# Intro page

Shown after the front page in the voter app, unless `frontPage.skipIntro` sends the front page's Start past it. Displays a list of the steps the voter will need to take, built from the data and settings by `IntroSteps`.

### Settings

- `elections.disallowSelection`: Affects whether the select elections step is shown.
- `elections.startFromConstituencyGroup`: Affects the order of the steps shown and the continue button’s behavior.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { IntroSteps } from '#lib/dynamic-components/introSteps/index.ts';
  import { introContinueRoute } from '#lib/routes/index.ts';

  // `getRoute` and `t` are stable references; `appSettings` and `dataRoot` are reactive accessors and are read as `voterCtx.X`.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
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
  <IntroSteps data-testid="voter-intro-steps" />

  {#snippet primaryActions()}
    <Button
      href={getRoute.current(
        introContinueRoute({
          appSettings: voterCtx.appSettings,
          constituencyGroups: voterCtx.dataRoot.constituencyGroups
        })
      )}
      variant="main"
      icon="next"
      text={t('dynamic.intro.continue')}
      data-testid="voter-intro-start" />
  {/snippet}
</MainContent>
