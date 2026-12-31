<!--@component

# Intro page

Shown after the front page in the voter app, unless `frontPage.skipIntro` sends the front page's Start past it. Displays a list of the steps the voter will need to take, built from the data and settings by `IntroSteps`.

### Settings

- `elections.disallowSelection`: Affects whether the select elections step is shown.
- `elections.startFromConstituencyGroup`: Affects the order of the steps shown and the continue button’s behavior.
- `intro.showSteps`: Whether the steps list is shown, with or without a video hero. A project that wants no intro page at all uses `frontPage.skipIntro`.

### Customization

- `pages.intro.hero`: The page's hero: the emoji, an image, a video or none. A video plays in the layout's video player with its captions and transcript.
- The ingress, `dynamic.intro.ingress`, renders as Markdown.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Markdown } from '#lib/components/markdown/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { IntroSteps } from '#lib/dynamic-components/introSteps/index.ts';
  import { PageHero, usePageHero } from '#lib/dynamic-components/pageHero/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { getVoterFlow } from '#lib/voterFlow/index.ts';
  import { page } from '$app/state';
  import type { NominationCount } from '#lib/api/base/dataTypes.ts';

  /** The counts the route's load reads for the steps. */
  const data = $derived(page.data as { nominationCounts?: Array<NominationCount> });

  // `getRoute` and `t` are stable references; `appSettings`, `appCustomization` and `dataRoot` are reactive accessors and are read as `voterCtx.X`.
  const voterCtx = getVoterContext();
  const { t } = voterCtx;
  const flow = getVoterFlow();

  const hero = usePageHero(() => voterCtx.appCustomization.current.pages?.intro?.hero);
</script>

{#snippet pageHero()}
  <PageHero hero={hero.current} emoji={t('dynamic.intro.heroEmoji')} data-testid="voter-intro-hero" />
{/snippet}

<MainContent title={t('dynamic.intro.title')} hero={hero.inFigure ? pageHero : undefined} data-testid="voter-intro">
  <Markdown
    text={t('dynamic.intro.ingress')}
    lang={overrideLang('dynamic.intro.ingress')}
    class="text-center not-last:mb-16"
    data-testid="voter-intro-ingress" />
  {#if voterCtx.appSettings.intro.showSteps}
    <IntroSteps nominationCounts={data.nominationCounts} data-testid="voter-intro-steps" />
  {/if}

  {#snippet primaryActions()}
    <Button
      href={flow.steps.next && flow.href(flow.steps.next.intent)}
      variant="main"
      icon="next"
      text={t('dynamic.intro.continue')}
      data-testid="voter-intro-start" />
  {/snippet}
</MainContent>
