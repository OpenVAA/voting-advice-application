<!--
@component The notice that a text was written by a language model and reviewed by the editors. Its `data-ai-generated` attribute marks the text as machine-written for programs that read the page.

### Properties

- Any valid properties of a `<p>` element

### Usage

```tsx
<AiGeneratedLabel />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { HTMLAttributes } from 'svelte/elements';

  let restProps: HTMLAttributes<HTMLParagraphElement> = $props();

  const { t } = getComponentContext();
</script>

<p data-ai-generated {...concatClass(restProps, 'small-info text-secondary')}>{t('questions.aiGenerated')}</p>
