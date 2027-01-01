<!--
@component A button that opens the question's extended information content in the app's drawer host.

The drawer is that of `questionInfoDrawer`, which opens over an open drawer, such as an entity's opinions, and closes when the question changes and on navigation.

### Properties

- `question`: The question whose expanded info to show.
- Any valid properties of a `<Button>` component

### Callback properties

- `onOpen`: A callback function to be executed when the drawer is opened, mostly for tracking.
- `onSectionCollapse`: A callback triggered when an info section is collapsed, with the section's localised title. Mostly used for tracking.
- `onSectionExpand`: A callback triggered when an info section is expanded, with the section's localised title. Mostly used for tracking.

### Usage

```tsx
<QuestionExtendedInfoButton {question} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { questionInfoDrawer } from './questionInfoDrawer.svelte';
  import type { QuestionExtendedInfoButtonProps } from './QuestionExtendedInfoButton.type';

  let {
    question,
    onOpen = undefined,
    onSectionCollapse = undefined,
    onSectionExpand = undefined,
    ...restProps
  }: QuestionExtendedInfoButtonProps = $props();

  const { t } = getComponentContext();

  const openInfo = questionInfoDrawer(() => question, {
    onOpen: () => onOpen?.(),
    onSectionCollapse: (title) => onSectionCollapse?.(title),
    onSectionExpand: (title) => onSectionExpand?.(title)
  });
</script>

<Button
  text={t('components.questionExtendedInfo.title')}
  icon="info"
  onclick={openInfo}
  data-testid="voter-questions-popup-info-button"
  {...restProps} />
