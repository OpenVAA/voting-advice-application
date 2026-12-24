# PageHero

The hero of a content page (About, Info, Privacy, intro, results) in a `<figure>`: the page's emoji, or the project's image hero.

- An absent or `emoji` hero shows the emoji, and the figure is presentational.
- An `image` hero shows a `PosterImage` with its light and dark URLs and its alt; without alt text it is decorative and the figure is presentational.
- A `video` or `none` hero is not rendered in the figure: the component renders nothing, and `usePageHero`'s `inFigure` tells the page not to pass it on. A video plays in the layout's video player, into which `usePageHero` loads it.

### Properties

- `hero`: The page's resolved hero. Default: `undefined`
- `emoji`: The page's emoji, from its translation key.
- Any valid attributes of a `<figure>` element.

### Usage

```tsx
const hero = usePageHero(() => appCtx.appCustomization.current.pages?.about?.hero);

{#snippet pageHero()}
  <PageHero hero={hero.current} emoji={t('dynamic.about.heroEmoji')} data-testid="voter-about-hero" />
{/snippet}

<MainContent title={t('about.title')} hero={hero.inFigure ? pageHero : undefined}>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/pageHero/PageHero.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/pageHero/PageHero.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/pageHero/PageHero.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/pageHero/PageHero.type.ts)
