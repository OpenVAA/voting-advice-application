<!--
@component Display the question's expandable information content.

### Properties

- `info`: The info content to show as a plain or HTML string.
- `question`: Optional. When given, the question's pros and cons are shown after the info. The question renders nothing extra if it has no arguments.
- `onCollapse`: A callback triggered when the info content is collapsed. Mostly used for tracking.
- `onExpand`: A callback triggered when the info content is expanded.  Mostly used for tracking.
- Any valid properties of an `<Expander>` component

### Usage

```tsx
<QuestionBasicInfo {info}/>
<QuestionBasicInfo {info} {question}/>
```
-->

<script lang="ts">
  import { Expander } from '#lib/components/expander/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import QuestionArguments from './QuestionArguments.svelte';
  import type { QuestionBasicInfoProps } from './QuestionBasicInfo.type';

  let {
    info,
    question = undefined,
    onCollapse = undefined,
    onExpand = undefined,
    ...restProps
  }: QuestionBasicInfoProps = $props();

  const { t } = getComponentContext();
</script>

<Expander onCollapse={() => onCollapse?.()} onExpand={() => onExpand?.()} title={t('common.readMore')} {...restProps}>
  {@html sanitizeHtml(info)}{#if question}
    {#key question.id}
      <QuestionArguments {question} class="mt-lg" data-testid="question-basic-info-arguments" />
    {/key}
  {/if}
</Expander>
