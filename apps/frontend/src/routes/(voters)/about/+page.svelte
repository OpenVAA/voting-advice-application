<!--@component

# About (the app) page

Displays information about the application.

### Settings

- `matching.organizationMatching`: Affects the information displayed.
- `about.showOrganizationMatching`: Whether the party-matching section is shown.
- `appVersion.source`: Shown as a link to the source code.
- `about.showSource`: Whether the source code link is shown.

### Customization

- `pages.about.hero`: The page's hero: the emoji, an image, a video in the layout's player, or none.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { Markdown } from '#lib/components/markdown/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { loadPageHeroVideo, PageHero, pageHeroInFigure } from '#lib/dynamic-components/pageHero/index.ts';

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);

  loadPageHeroVideo(() => ctx.appCustomization.current.pages?.about?.hero);

  const { topBarSettings } = getLayoutContext();
  topBarSettings.use({
    actions: {
      return: 'show',
      returnButtonLabel: t('common.returnHome')
    }
  });
</script>

{#snippet pageHero()}
  <PageHero
    hero={ctx.appCustomization.current.pages?.about?.hero}
    emoji={t('dynamic.about.heroEmoji')}
    data-testid="voter-about-hero" />
{/snippet}

<MainContent
  title={t('about.title')}
  hero={pageHeroInFigure(ctx.appCustomization.current.pages?.about?.hero) ? pageHero : undefined}>
  {#snippet heading()}
    <HeadingGroup>
      <PreHeading class="text-primary">{t('dynamic.appName')}</PreHeading>
      <h1 tabindex="-1">{t('about.title')}</h1>
    </HeadingGroup>
  {/snippet}

  <Markdown text={t('about.content')} data-testid="voter-about-content" />

  {#if appSettings.matching.organizationMatching !== 'none' && appSettings.about.showOrganizationMatching}
    <h2 class="mb-md mt-xl">{t('about.organizationMatching.title')}</h2>
    <Markdown
      text={t('about.organizationMatching.content', {
        organizationMatching: appSettings.matching.organizationMatching
      })}
      data-testid="voter-about-organization-matching" />
  {/if}

  {#if appSettings.appVersion.source && appSettings.about.showSource}
    <h2 class="mb-md mt-lg">{t('about.source.title')}</h2>
    <p>
      {t('about.source.content')}
      <a
        href={appSettings.appVersion.source}
        target="_blank"
        class="small-label me-md bg-base-300 px-md py-sm inline-block rounded-[1rem]"
        data-testid="voter-about-source-link">{t('about.source.sitename')}</a>
    </p>
  {/if}

  {#snippet primaryActions()}
    <Button
      variant="main"
      href={getRoute.current('Home')}
      text={t('common.returnHome')}
      data-testid="voter-about-return" />
  {/snippet}
</MainContent>
