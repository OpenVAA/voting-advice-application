# PageTitle

# Page title

The `h1` of a page in every app, with the icon of the page's section before it when the page has one. The icon's size, distance and colour are set here alone.

The heading takes focus after a navigation, so it carries `tabindex="-1"`.

### Properties

- `title`: the page's title.
- `icon`: the icon of the page's section.
- Any valid attributes of an `<h1>` element.

### Usage

```tsx
<PageTitle title={t('bookmarks.title')} icon="bookmarks" />
```

## Source

- Component: [apps/frontend/src/lib/components/pageTitle/PageTitle.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/pageTitle/PageTitle.svelte)
- Types: [apps/frontend/src/lib/components/pageTitle/PageTitle.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/pageTitle/PageTitle.type.ts)
