<!--@component

# Voter app frontpage

The frontpage of the app for voters.

### Settings

- `survey.showIn`: Affects whether the survey banner is shown.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { PosterImage } from '#lib/components/posterImage/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { Footer } from '#lib/dynamic-components/footer/index.ts';
  import { SurveyBanner } from '#lib/dynamic-components/survey/banner/index.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  const { pageStyles } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // Edit layout
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

<MainContent title={t('dynamic.appName')} data-testid="voter-home">
  {#snippet hero()}
    <PosterImage
      src={ctx.appCustomization.current.poster?.url ?? '/images/hero.png'}
      srcDark={ctx.appCustomization.current.poster?.urlDark}
      alt={ctx.appCustomization.current.poster?.alt} />
  {/snippet}

  <Button
    variant="main"
    href={getRoute.current('Intro')}
    text={t('dynamic.frontPage.startButton')}
    data-testid="voter-home-start" />

  <p class="mt-lg text-center">
    {t('dynamic.frontPage.ingress', {
      electionDate: new Date()
    })}
  </p>

  <a href={getRoute.current('Info')} class="btn btn-ghost w-full max-w-md" data-testid="voter-home-info-link"
    >{t('info.title')}</a>
  <a href={getRoute.current('About')} class="btn btn-ghost w-full max-w-md" data-testid="voter-home-about-link"
    >{t('about.title')}</a>

  {#if appSettings.survey?.showIn?.includes('frontpage')}
    <SurveyBanner class="mt-lg" />
  {/if}

  <Footer />
</MainContent>
