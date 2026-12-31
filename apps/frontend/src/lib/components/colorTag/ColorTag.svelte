<!--
@component Displays a tag whose text has the given colour. Used by `CategoryTag` and `ElectionTag`.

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
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { ColorTagProps } from './ColorTag.type';

  let { text, color, suffix, size = 'md', onShadedBg, ...restProps }: ColorTagProps = $props();

  let tagStyles = $derived.by(() => {
    let classes = `tag ${onShadedBg ? 'bg-base-100' : 'bg-base-200'}`;
    let styles = '';
    if (size === 'sm') classes += ' px-8 py-4';
    if (color?.normal) {
      styles += ` --tag-color: ${color.normal};`;
      classes += ' text-[var(--tag-color)]';
    }
    if (color?.dark) {
      styles += ` --tag-color-dark: ${color.dark};`;
      classes += ' dark:text-[var(--tag-color-dark)]';
    }
    return { classes, styles };
  });
</script>

<span {...concatClass(restProps, tagStyles.classes)} style={tagStyles.styles}>
  {text}
  {#if suffix}
    <span>{suffix}</span>
  {/if}
</span>
