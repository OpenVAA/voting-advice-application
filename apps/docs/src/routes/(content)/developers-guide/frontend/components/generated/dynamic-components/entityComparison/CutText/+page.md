# CutText

A text cut to three lines. When some of it is left out, a button below it asks for the whole.

### Properties

- `label`: The accessible name of the button, which has to contain the text it shows, `common.showMore`.
- `onOpen`: Called when the user asks for the whole text.
- `children`: The text.

### Usage

```tsx
<CutText label="Show more: Ada Alpha, Education" onOpen={openAnswer}>
  {text}
</CutText>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/entityComparison/CutText.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/CutText.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/entityComparison/CutText.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/entityComparison/CutText.type.ts)
