<!--@component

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
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import type { PageTitleProps } from './PageTitle.type';

  let { title, icon, ...restProps }: PageTitleProps = $props();
</script>

<h1 tabindex="-1" {...restProps}>
  {#if icon}<Icon
      name={icon}
      size="lg"
      class="me-8 inline-block align-[-0.35em]"
      data-testid="page-title-icon" />{/if}{title}
</h1>
