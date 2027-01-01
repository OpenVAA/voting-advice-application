# CategoryTag

Used to display a question category tag with the category's color.

### Properties

- `category`: The `QuestionCategory` object.
- `variant`: Whether to use an abbreviation or the full name. Default: `'full'`
- `suffix`: An optional suffix to add after the category name, e.g. '1/3'.
- `size`: The size of the tag. Use `'sm'` in compact lists. Default: `'md'`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- Any valid attributes of a `<span>` element

### Usage

```tsx
<CategoryTag category={question.category} />
```

## Source

- Component: [apps/frontend/src/lib/components/categoryTag/CategoryTag.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/categoryTag/CategoryTag.svelte)
- Types: [apps/frontend/src/lib/components/categoryTag/CategoryTag.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/categoryTag/CategoryTag.type.ts)
