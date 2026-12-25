<!--@component

# Question import row details

What a question's row in the import's preview shows when the change alters what its stored answers mean: the answer counts and those changes, worded as the question editor's confirmation words them.

### Properties

- `row`: the plan row.

### Usage

```tsx
<QuestionImportRowDetails {row} />
```
-->

<script lang="ts">
  import { SemanticChanges } from '#lib/admin/questions/components/index.ts';
  import type { ImportRowDetailsProps } from '#lib/admin/collections/import/importDescription.type.ts';
  import type { QuestionConfirmation } from '../importPlan.type';

  let { row }: ImportRowDetailsProps = $props();

  const confirm = $derived(row.confirm as QuestionConfirmation | undefined);
</script>

{#if confirm}
  <SemanticChanges changes={confirm.changes} counts={confirm.counts} data-testid="admin-import-semantic" />
{/if}
