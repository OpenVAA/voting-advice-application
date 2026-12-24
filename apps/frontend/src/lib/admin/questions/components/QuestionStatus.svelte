<!--@component

# Question status

The status cell of one question in the Admin App's question list: whether voters see it, as a word beside an icon, and, under it, what a draft lacks before it may be published.

- The icon is hidden from assistive technology; the word carries the status.
- The readiness line is shown only while the question itself is a draft and lacks something. Its languages are named by their names and its reasons joined in the UI locale.

### Properties

- `status`: `visible`, `draft` or `hiddenByCategory`.
- `reasons`: what the question lacks before it may be published.
- `id`: the id of the readiness line.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<QuestionStatus status={effectiveStatus(question, category)} reasons={questionReadiness(question, locales)} id="{question.id}-readiness" />
```
-->

<script lang="ts">
  import { projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { STATUS_KEYS } from '../labels.ts';
  import { readinessMessage } from '../readinessMessages.ts';
  import type { QuestionStatusProps } from './QuestionStatus.type';

  let { status, reasons, id, ...restProps }: QuestionStatusProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const localeNames = $derived(projectLocaleNames(ctx.locale));

  const readiness = $derived(
    status === 'draft' && reasons.length > 0
      ? readinessMessage(reasons, { t, locale: ctx.locale, localeNames, questionName: (questionId) => questionId })
      : undefined
  );
</script>

<div {...concatClass(restProps, 'gap-xs flex flex-col')}>
  <span class="gap-xs flex items-start">
    <Icon name={status === 'visible' ? 'show' : 'hide'} class="text-secondary" aria-hidden="true" />
    {t(STATUS_KEYS[status])}
  </span>
  {#if readiness}
    <p {id} class="small-info gap-xs flex items-start">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
      {readiness}
    </p>
  {/if}
</div>
