<!--@component

# Issue list

Validation issues of the branding settings that no field of the page shows, each by its path and its message. The message is the validator's own English text, for whoever corrects the settings, and is marked up as English.

### Properties

- `issues`: the issues to list.
- Any valid attributes of a `<ul>` element.

### Usage

```tsx
<IssueList issues={editor.invalidMembers} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { IssueListProps } from './IssueList.type';

  let { issues, ...restProps }: IssueListProps = $props();
</script>

<ul {...concatClass(restProps, 'ps-lg list-disc')}>
  {#each issues as { path, message }, index (index)}
    <li>{path}: <span lang="en">{message}</span></li>
  {/each}
</ul>
