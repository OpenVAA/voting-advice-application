<!--@component

# Voter app frontpage

The frontpage of the app for voters. Below the links to Info and About it lists the project's partner logos, when it has any.

### Settings

- `frontPage.showSteps`: Affects whether the steps the voter will take are listed below the ingress.
- `frontPage.skipIntro`: Affects whether Start leads to `/intro` or past it, where `/intro`'s Continue leads.
- `survey.showIn`: Affects whether the survey banner is shown.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { PosterImage } from '#lib/components/posterImage/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { Footer } from '#lib/dynamic-components/footer/index.ts';
  import { IntroSteps } from '#lib/dynamic-components/introSteps/index.ts';
  import { PartnerLogoStrip } from '#lib/dynamic-components/partnerLogoStrip/index.ts';
  import { SurveyBanner } from '#lib/dynamic-components/survey/banner/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { introContinueRoute } from '#lib/routes/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // `getRoute` and `t` are stable references; `appSettings`, `dataRoot` and `appCustomization` are read as `voterCtx.X`.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  const { pageStyles } = getLayoutContext();

  /** Where Start leads: `/intro`, or with `frontPage.skipIntro` where `/intro`'s Continue leads. */
  const startHref = $derived(
    voterCtx.appSettings.frontPage.skipIntro
      ? getRoute.current(
          introContinueRoute({
            appSettings: voterCtx.appSettings,
            constituencyGroups: voterCtx.dataRoot.constituencyGroups
          })
        )
      : getRoute.current('Intro')
  );

  ////////////////////////////////////////////////////////////////////
  // Edit layout
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

<MainContent title={t('dynamic.appName')} data-testid="voter-home">
  {#snippet hero()}
    <PosterImage
      src={voterCtx.appCustomization.current.poster?.url ?? '/images/hero.png'}
      srcDark={voterCtx.appCustomization.current.poster?.urlDark}
      alt={voterCtx.appCustomization.current.poster?.alt} />
  {/snippet}

  <Button variant="main" href={startHref} text={t('dynamic.frontPage.startButton')} data-testid="voter-home-start" />

  <p class="mt-lg text-center" lang={overrideLang('dynamic.frontPage.ingress')}>
    {t('dynamic.frontPage.ingress', {
      electionDate: new Date()
    })}
  </p>

  {#if voterCtx.appSettings.frontPage.showSteps}
    <IntroSteps nominationCounts={data.nominationCounts} class="my-lg mx-auto" data-testid="voter-home-steps" />
  {/if}

  <a href={getRoute.current('Info')} class="btn btn-ghost w-full max-w-md" data-testid="voter-home-info-link"
    >{t('info.title')}</a>
  <a href={getRoute.current('About')} class="btn btn-ghost w-full max-w-md" data-testid="voter-home-about-link"
    >{t('about.title')}</a>

  {#if voterCtx.appSettings.survey?.showIn?.includes('frontpage')}
    <SurveyBanner class="mt-lg" />
  {/if}

  {#if voterCtx.appCustomization.current.partnerLogos?.length}
    <PartnerLogoStrip logos={voterCtx.appCustomization.current.partnerLogos} class="mt-xl" />
  {/if}

  <Footer />
</MainContent>
