<!--
@component Show a question's text, in which the terms defined for it open their definitions.

### Properties

- `question`: The question.

### Usage

```tsx
<h3><QuestionText {question} /></h3>
```
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { Term } from '#lib/components/term/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { termParts } from '#lib/utils/questions/index.ts';
  import type { QuestionTextProps } from './QuestionText.type';

  let { question }: QuestionTextProps = $props();

  const { t } = getComponentContext();

  const parts = $derived(termParts(question.text, getCustomData(question).terms, t));
</script>

{#each parts as { text, definition, isAiGenerated }, i (i)}{#if definition}<Term
      definition={isAiGenerated ? `${definition} (${t('questions.aiGenerated')})` : definition}>{text}</Term
    >{:else}{text}{/if}{/each}
