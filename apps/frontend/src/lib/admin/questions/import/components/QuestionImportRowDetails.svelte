<!--@component

# Question import row details

What the row of a question, or of a category whose type changes, shows in the import's preview when the change alters what stored answers mean or the wording they were given to: the answer counts and those changes, worded as the question editor's confirmation words them.

### Properties

- `row`: the plan row.

### Usage

```tsx
<QuestionImportRowDetails {row} />
```
-->

<script lang="ts">
  import { SemanticChanges } from '#lib/admin/questions/components/index.ts';
  import { categoryCountsText } from '#lib/admin/questions/semanticText.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { ImportRowDetailsProps } from '#lib/admin/collections/import/importDescription.type.ts';
  import type { QuestionConfirmation } from '../importPlan.type';

  let { row }: ImportRowDetailsProps = $props();

  const { t } = getAppContext();

  const isCategory = $derived(row.kind === 'category');
  const confirm = $derived(row.confirm as QuestionConfirmation | undefined);
</script>

{#if confirm}
  {#if isCategory}
    <p>{categoryCountsText(confirm.counts, t)}</p>
  {/if}
  <SemanticChanges
    changes={confirm.changes}
    wording={confirm.wording}
    counts={isCategory ? undefined : confirm.counts}
    data-testid="admin-import-semantic" />
{/if}
