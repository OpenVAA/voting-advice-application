# OpenGraphTags

# Open Graph tags

Puts the link-preview tags of the Voter App in the page head: `og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image` (with `og:image:alt`, and its size for the shipped image), `og:locale`, the `summary_large_image` Twitter card with its title and description, and `meta name="description"`.

- The title and description are `dynamic.share.title` and `dynamic.share.description`, which a project overrides per locale through its translation overrides; the site name is `dynamic.appName`.
- The image is the project's share image, else its Voter App poster unless that is WebP, else the shipped `/images/share-default.png` (see `shareImageOf`).
- `og:url` is the front page in the current locale, never the current URL, so a shared link carries no answers or selections.
- Absolute URLs take the request's origin from `page.url`, which adapter-node sets from `ORIGIN` in production rather than from request headers.
- It reads no load data, so no `load` reads the URL for these tags.

### Usage

```tsx
<OpenGraphTags />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/openGraph/OpenGraphTags.type.ts)
