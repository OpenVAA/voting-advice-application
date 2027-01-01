<!--
@component Used to display a question category tag with the category's color.

### Properties

- `category`: The `QuestionCategory` object.
- `variant`: Whether to use an abbreviation or the full name. Default: `'full'`
- `suffix`: An optional suffix to add after the category name, e.g. '1/3'.
- `size`: The size of the tag. Use `'sm'` in compact lists. Default: `'md'`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- Any valid attributes of a `<span>` element

### Usage

```tsx
<CategoryTag category={question.category}/>
```
-->

<script lang="ts">
  import { ColorTag } from '#lib/components/colorTag/index.ts';
  import type { CategoryTagProps } from './CategoryTag.type';

  let { category, variant = 'full', suffix, size, onShadedBg, ...restProps }: CategoryTagProps = $props();
</script>

<ColorTag
  {...restProps}
  text={variant === 'full' ? category.name : category.shortName}
  color={category.color}
  {suffix}
  {size}
  {onShadedBg}
  data-testid="category-tag" />
