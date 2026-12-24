<!--
@component Used to group the page's main headings, such as a pre-heading (kicker) and the main title.

### Properties

- `aria-roledescription`: The Aria role description of the `<hgroup>` element. Default: `t('components.headingGroup.roleDescription')`
- `role`: The Aria role of the `<hgroup>` element. Default: `'group'`
- Any valid attributes of a `<hgroup>` element.

### Snippets

- `children`: the contents of the heading group.

### Usage

```tsx
<HeadingGroup>
  <PreHeading><CategoryTag {category} /></PreHeading>
  <h1>{question.text}</h1>
</HeadingGroup>
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { HeadingGroupProps } from './HeadingGroup.type';

  let { children, ...restProps }: HeadingGroupProps = $props();

  const { t } = getComponentContext();
</script>

<hgroup aria-roledescription={t('components.headingGroup.roleDescription')} role="group" {...restProps}>
  {@render children?.()}
</hgroup>
