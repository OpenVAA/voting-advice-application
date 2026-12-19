<!--
@component
Renders a project content text written in Markdown, such as a page body or ingress.

The text goes through `renderMarkdown`, so the output holds only the content allow-list: `h2`-`h4`, paragraphs, lists, links (forced `rel="noopener noreferrer"`), bold, italic, line breaks and quotes. The `div` has no class of its own, so the page's own text styles apply.

### Properties

- `text`: The Markdown text. Default: `undefined`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<Markdown text={t('about.content')} data-testid="voter-about-content" />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import { renderMarkdown } from '#lib/utils/markdown.ts';
  import type { MarkdownProps } from './Markdown.type';

  let { text, ...restProps }: MarkdownProps = $props();
</script>

<div {...concatClass(restProps, '')}>
  {@html renderMarkdown(text)}
</div>
