<!--
@component A horizontal rule with a short text in its middle, such as "or" between two ways of doing the same thing.

The text takes the `.divider` style. The lines are decorative; the text is read as ordinary text. It has a small margin above and below, which a caller's `class` can override.

### Properties

- `text`: The text shown between the two lines.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<TextDivider text="or answer all in one go" />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { TextDividerProps } from './TextDivider.type';

  let { text, ...restProps }: TextDividerProps = $props();
</script>

<div data-testid="text-divider" {...concatClass(restProps, 'divider my-sm w-full')}>{text}</div>
