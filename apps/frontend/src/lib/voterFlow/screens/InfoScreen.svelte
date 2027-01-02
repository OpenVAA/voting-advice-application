<!--@component

# Info (about the elections) page

Displays information about the elections in the VAA.

### Settings

- `info.showElectionDate`: Whether each election's date line is shown.

### Customization

- `pages.info.hero`: The page's hero: the emoji, an image, a video in the layout's player, or none.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Markdown } from '#lib/components/markdown/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { PageHero, usePageHero } from '#lib/dynamic-components/pageHero/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';

  const ctx = getAppContext();
  const { getRoute, t } = ctx;
  // dataRoot is identity-stable (#version-bridge): NEVER bind it to an intermediate $derived alias and read through the alias — the alias yields the same DataRoot ref on each #version bump, so Svelte 5 skips downstream notification and the cold/direct-URL election region stays empty. Read `ctx.dataRoot.<prop>` directly inside each consuming tracking scope. See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.

  const hero = usePageHero(() => ctx.appCustomization.current.pages?.info?.hero);

  const { topBarSettings } = getLayoutContext();
  topBarSettings.use({
    actions: {
      return: 'show',
      returnButtonLabel: t('common.returnHome')
    }
  });
</script>

{#snippet pageHero()}
  <PageHero hero={hero.current} emoji={t('dynamic.info.heroEmoji')} data-testid="voter-info-hero" />
{/snippet}

<MainContent title={t('info.title')} hero={hero.inFigure ? pageHero : undefined}>
  <Markdown
    text={t('dynamic.info.content')}
    lang={overrideLang('dynamic.info.content')}
    data-testid="voter-info-content" />

  {#if ctx.dataRoot.elections}
    <div class="items-stretch" data-testid="voter-info-election-list">
      {#each ctx.dataRoot.elections ?? [] as { name, date, info }}
        {#if ctx.dataRoot.elections.length > 1}
          <h2 class="mb-md mt-lg">{name}</h2>
        {/if}
        <p>{info}</p>
        {#if date && ctx.appSettings.info.showElectionDate}
          <p lang={overrideLang('dynamic.info.dateInfo')}>{t('dynamic.info.dateInfo', { electionDate: date })}</p>
        {/if}
      {/each}
    </div>
  {/if}

  {#snippet primaryActions()}
    <Button
      variant="main"
      href={getRoute.current('Home')}
      text={t('common.returnHome')}
      data-testid="voter-info-return" />
  {/snippet}
</MainContent>
