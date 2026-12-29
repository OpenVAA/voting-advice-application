<!--@component

# Semantic changes

The list, inside the question editor's confirmation, of the changes a save makes that alter what the question's stored answers mean, after the texts it rewords.

- One item per reworded text and then per change, in the given order, each one localised sentence.
- Types and category types are named by their labels; a choice by its label in the UI locale, resolved as `translate` resolves it, else by its position or, for a removed choice, its id.
- Limits and scope parts are named by their labels and joined as the UI locale joins a list; a ranking question's limits use the ranking labels.
- No item names a candidate or party.
- With `counts`, a paragraph before the list states how many answers candidates and parties have given, or that they could not be read.
- With `intro`, a paragraph after the counts introduces the list.

### Properties

- `changes`: the changes, as `semanticDiff` returns them.
- `wording`: the reworded texts, as `wordingChanges` returns them. @default none
- `counts`: the question's answer counts, `null` when they could not be read. @default none, and no paragraph
- `intro`: the sentence that introduces the list. @default none, and no paragraph
- Any valid attributes of the `<ul>` element.

### Usage

```tsx
<SemanticChanges changes={semanticDiff({ stored, storedCategoryType, model, targetCategoryType, locales })} />
```
-->

<script lang="ts">
  import { answerCountsText, semanticChangeText, wordingChangeText } from '#lib/admin/questions/semanticText.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { SemanticChangesProps } from './SemanticChanges.type';

  let { changes, wording = [], counts, questions = 1, intro, ...restProps }: SemanticChangesProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
</script>

{#if counts !== undefined}
  <p>{answerCountsText(counts, t, questions)}</p>
{/if}
{#if intro}
  <p>{intro}</p>
{/if}
<ul {...concatClass(restProps, 'list-disc ps-lg gap-xs flex flex-col')}>
  {#each wording as field (field)}
    <li>{wordingChangeText(field, t)}</li>
  {/each}
  {#each changes as change, index (index)}
    <li>{semanticChangeText(change, ctx.locale, t)}</li>
  {/each}
</ul>
