<!--@component

# Open Graph tags

Puts the link-preview tags of the Voter App in the page head: `og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image` (with `og:image:alt`, and its size for the shipped image), `og:locale`, the `summary_large_image` Twitter card with its title and description, and `meta name="description"`.

- The title and description are `dynamic.share.title` and `dynamic.share.description`, which a project overrides per locale through its translation overrides; the site name is `dynamic.appName`.
- The image is the project's share image, else its Voter App poster unless that is WebP, else the shipped `/images/share-default.png` (see `shareImageOf`).
- `og:url` is the front page in the current locale, never the current URL, so a shared link carries no answers or selections.
- Absolute URLs take the request's origin from `page.url`, the project's own host: adapter-node sets it from `ORIGIN` when the deployment serves one project, and from the host the request came to when each host has its own project.
- It reads no load data, so no `load` reads the URL for these tags.

### Usage

```tsx
<OpenGraphTags />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { absoluteUrl, shareImageOf } from '#lib/utils/shareImage.ts';
  import { page } from '$app/state';

  // Reactive accessors (`appCustomization`, `locale`) are read off `ctx` in place.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  const title = $derived(t('dynamic.share.title'));
  const description = $derived(t('dynamic.share.description'));
  const image = $derived(shareImageOf(ctx.appCustomization.current));
  const imageUrl = $derived(absoluteUrl(image.url, page.url.origin));
  const frontPageUrl = $derived(absoluteUrl(getRoute.current('Home'), page.url.origin));
</script>

<svelte:head>
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content={t('dynamic.appName')} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={frontPageUrl} />
  <meta property="og:image" content={imageUrl} />
  {#if image.alt}
    <meta property="og:image:alt" content={image.alt} />
  {/if}
  {#if image.width && image.height}
    <meta property="og:image:width" content={String(image.width)} />
    <meta property="og:image:height" content={String(image.height)} />
  {/if}
  <meta property="og:locale" content={ctx.locale} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={description} />
</svelte:head>
