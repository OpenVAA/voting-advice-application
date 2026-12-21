<!--
@component Show a question's info: the button that opens its extended info while that is enabled and the question has any, else the basic info expander, else nothing.

### Dynamic component

This is a dynamic component, because it reads the settings via `AppContext`. The extended info opens in the app's `DrawerHost`.

### Properties

- `question`: The question whose info to show.
- `data-testid`: The test id of the basic info expander.

### Callback properties

- `onOpen`: Called when the extended info is opened.
- `onSectionCollapse`, `onSectionExpand`: Called when a section of the extended info is collapsed or expanded, with its title.
- `onCollapse`, `onExpand`: Called when the basic info is collapsed or expanded.

### Settings

- `questions.interactiveInfo.enabled`: Whether a question with extended info (info text, info sections, arguments or terms) shows the extended-info button instead of the basic info expander.

### Usage

```tsx
<QuestionInfo {question} onOpen={() => track('questionExtendedInfo_open')} />
```
-->

<script lang="ts">
  import { QuestionBasicInfo, QuestionExtendedInfoButton } from '#lib/components/questions/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { hasExtendedInfo } from '#lib/utils/questions/index.ts';
  import type { QuestionInfoProps } from './QuestionInfo.type';

  let {
    question,
    onOpen,
    onSectionCollapse,
    onSectionExpand,
    onCollapse,
    onExpand,
    'data-testid': testId
  }: QuestionInfoProps = $props();

  // appSettings is a reactive accessor: read off the context, never destructured.
  const ctx = getAppContext();

  const extended = $derived(!!ctx.appSettings?.questions?.interactiveInfo?.enabled && hasExtendedInfo(question));
</script>

{#if extended}
  <div class="flex items-center justify-center">
    <QuestionExtendedInfoButton {question} {onOpen} {onSectionCollapse} {onSectionExpand} />
  </div>
{:else if question.info}
  <QuestionBasicInfo info={question.info} {onCollapse} {onExpand} data-testid={testId} />
{/if}
