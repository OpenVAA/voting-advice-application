# Markdown

Renders a project content text written in Markdown, such as a page body or ingress.

The text goes through `renderMarkdown`, so the output holds only the content allow-list: `h2`-`h4`, paragraphs, lists, links (forced `rel="noopener noreferrer"`), bold, italic, line breaks and quotes. The `div` has no class of its own, so the page's own text styles apply.

### Properties

- `text`: The Markdown text. Default: `undefined`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<Markdown text={t('about.content')} data-testid="voter-about-content" />
```

## Source

- Component: [apps/frontend/src/lib/components/markdown/Markdown.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/markdown/Markdown.svelte)
- Types: [apps/frontend/src/lib/components/markdown/Markdown.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/markdown/Markdown.type.ts)
