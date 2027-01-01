# ColorTag

Displays a tag whose text has the given colour. Used by `CategoryTag` and `ElectionTag`.

### Properties

- `text`: The text of the tag.
- `color`: The colour of the tag's text, or `null` for the default colour. Default: `undefined`
- `suffix`: An optional suffix to add after the text, e.g. '1/3'.
- `size`: The size of the tag. Use `'sm'` in compact lists. Default: `'md'`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- Any valid attributes of a `<span>` element

### Usage

```tsx
<ColorTag text={category.name} color={category.color} />
```

## Source

- Component: [apps/frontend/src/lib/components/colorTag/ColorTag.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/colorTag/ColorTag.svelte)
- Types: [apps/frontend/src/lib/components/colorTag/ColorTag.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/colorTag/ColorTag.type.ts)
