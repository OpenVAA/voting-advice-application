<!--
@component Used to display an election tag with the election's color.

Used when the application has multiple elections and question may apply to only some of them.

### Properties

- `election`: The `Election` object.
- `variant`: Whether to use an abbreviation or the full name. Default: `'short'`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. Default: `false`
- Any valid attributes of a `<span>` element.

### Usage

```tsx
<ElectionTag {election}/>
```
-->

<script lang="ts">
  import { ColorTag } from '#lib/components/colorTag/index.ts';
  import type { ElectionTagProps } from './ElectionTag.type';

  let { election, variant = 'short', onShadedBg, ...restProps }: ElectionTagProps = $props();
</script>

<ColorTag
  {...restProps}
  text={variant === 'full' ? election.name : election.shortName}
  color={election.color}
  {onShadedBg}
  data-testid="election-tag" />
