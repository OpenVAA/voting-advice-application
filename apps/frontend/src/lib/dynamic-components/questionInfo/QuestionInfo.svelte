<!--
@component Show a question's info: the button that opens its extended info while that is enabled and the question has any, else the basic info expander, else nothing.

### Dynamic component

This is a dynamic component, because it reads the settings and sends tracking events via `AppContext`. The extended info opens in the app's `DrawerHost`.

### Properties

- `question`: The question whose info to show.
- `showArguments`: Whether the basic info expander also shows the question's pros and cons, in which case a question with arguments but no info text gets the expander too. @default `false`
- `data-testid`: The test id of the basic info expander.

### Tracking events

- `questionExtendedInfo_open`: The extended info is opened.
- `questionExtendedInfo_collapseSection`, `questionExtendedInfo_expandSection`: A section of the extended info is collapsed or expanded. Contains the section's `title`.
- `questionInfo_collapse`, `questionInfo_expand`: The basic info is collapsed or expanded.

### Settings

- `questions.interactiveInfo.enabled`: Whether a question with extended info (info text, info sections, arguments or terms) shows the extended-info button instead of the basic info expander.

### Usage

```tsx
<QuestionInfo {question} />
```
-->

<script lang="ts">
  import { QuestionBasicInfo, QuestionExtendedInfoButton } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { hasArguments, hasExtendedInfo } from '#lib/utils/questions/index.ts';
  import type { QuestionInfoProps } from './QuestionInfo.type';

  let { question, showArguments = false, 'data-testid': testId }: QuestionInfoProps = $props();

  // appSettings is a reactive accessor: read off the context, never destructured.
  const ctx = getAppContext();
  const { track } = ctx;

  const extended = $derived(!!ctx.appSettings?.questions?.interactiveInfo?.enabled && hasExtendedInfo(question));
</script>

{#if extended}
  <div class="flex items-center justify-center">
    <QuestionExtendedInfoButton
      {question}
      onOpen={() => track('questionExtendedInfo_open')}
      onSectionCollapse={(title) => track('questionExtendedInfo_collapseSection', { title })}
      onSectionExpand={(title) => track('questionExtendedInfo_expandSection', { title })} />
  </div>
{:else if question.info || (showArguments && hasArguments(question))}
  <QuestionBasicInfo
    info={question.info}
    question={showArguments ? question : undefined}
    onCollapse={() => track('questionInfo_collapse')}
    onExpand={() => track('questionInfo_expand')}
    data-testid={testId} />
{/if}
