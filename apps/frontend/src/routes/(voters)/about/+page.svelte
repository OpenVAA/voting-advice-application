<!--@component

# About (the app) page

Displays information about the application.

### Settings

- `matching.organizationMatching`: Affects the information displayed.
- `appVersion.source`: Shown as a link to the source code.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { resolveOrganizationMatching } from '#lib/utils/organizationMatching.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // appSettings is a reactive accessor — read via ctx.X, never destructure.
  const appSettings = $derived(ctx.appSettings);
  const organizationMatching = $derived(resolveOrganizationMatching(appSettings.matching?.organizationMatching));

  const { topBarSettings } = getLayoutContext();
  topBarSettings.use({
    actions: {
      return: 'show',
      returnButtonLabel: t('common.returnHome')
    }
  });
</script>

<MainContent title={t('about.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.about.heroEmoji')} />
    </figure>
  {/snippet}

  {#snippet heading()}
    <HeadingGroup>
      <PreHeading class="text-primary">{t('dynamic.appName')}</PreHeading>
      <h1>{t('about.title')}</h1>
    </HeadingGroup>
  {/snippet}

  <div data-testid="voter-about-content">
    {@html sanitizeHtml(t('about.content'))}
  </div>

  {#if organizationMatching !== 'none'}
    <h2 class="mb-md mt-xl">{t('about.organizationMatching.title')}</h2>
    <div data-testid="voter-about-organization-matching">
      {@html sanitizeHtml(t('about.organizationMatching.content', { partyMatchingMethod: organizationMatching }))}
    </div>
  {/if}

  {#if appSettings.appVersion.source}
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
