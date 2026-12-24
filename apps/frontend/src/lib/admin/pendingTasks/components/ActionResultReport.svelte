<!--@component

# Action result report

What became of each row of an applied accept or reject: one line per row, naming the row and its outcome, for the rows an action was sent for and then for those it left out, with why.

- An outcome names the refusal: the election requires a party, someone changed the row meanwhile, no permission, a duplicate, several parties with the name, not found, or a failure.
- When the mail of the outcomes to the contestants failed, it says so; the decisions stand.
- Its heading takes focus when it appears, so a keyboard or screen-reader user lands on the report.
- With `onDismiss`, its heading row ends with a Dismiss message button; the caller removes the report and moves focus on.

### Properties

- `results`: one result per action, in the actions' order.
- `rowIdOfAction`: the id of the row of each action.
- `skipped`: the rows no action was sent for, and why. @default []
- `rows`: the rows as they were when the actions were sent.
- `noticeFailed`: whether the mail of the outcomes failed.
- Any valid attributes of a `<section>` element.

### Callbacks

- `onDismiss`: called by Dismiss message.

The report carries the test id `admin-pending-tasks-result`, its heading `-heading`, its Dismiss message `-dismiss`, each line `-row` and the failed mail `-notice-failed`.

### Usage

```tsx
<ActionResultReport results={reply.results} rowIdOfAction={plan.rowIdOfAction} skipped={plan.skipped} rows={sentRows} noticeFailed={reply.noticeFailed} onDismiss={() => (report = null)} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isAllianceRow, outcomeKey, skipReasonKey } from '../labels';
  import { rowSubject } from '../subject';
  import type { ActionResultReportProps } from './ActionResultReport.type';

  let {
    results,
    rowIdOfAction,
    skipped = [],
    rows,
    noticeFailed,
    onDismiss,
    ...restProps
  }: ActionResultReportProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const TEST_ID = 'admin-pending-tasks-result';
  const uid = $props.id();
  const headingId = `${uid}-heading`;

  let heading = $state<HTMLHeadingElement | undefined>();

  function subjectOf(rowId: string | undefined): string {
    const noName = t('adminApp.pendingTasks.noName');
    const row = rows.find(({ id }) => id === rowId);
    return row ? rowSubject(row, ctx.locale, noName) : noName;
  }

  function isAlliance(rowId: string | undefined): boolean {
    const row = rows.find(({ id }) => id === rowId);
    return !!row && isAllianceRow(row);
  }

  const lines = $derived.by(() => {
    return [
      ...results.map((result, index) => ({
        key: `action-${index}`,
        subject: subjectOf(rowIdOfAction[result.index]),
        outcome: t(outcomeKey(result.outcome, isAlliance(rowIdOfAction[result.index]))),
        done: result.outcome === 'done'
      })),
      ...skipped.map(({ rowId, why }) => ({
        key: `skipped-${rowId}`,
        subject: subjectOf(rowId),
        outcome: t(skipReasonKey(why, isAlliance(rowId))),
        done: false
      }))
    ];
  });

  onMount(() => heading?.focus());

  /** Move focus to the report's heading, for a caller whose dialog took focus back on closing. */
  export function focus(): void {
    heading?.focus();
  }
</script>

<section {...concatClass(restProps, 'gap-sm flex flex-col')} aria-labelledby={headingId} data-testid={TEST_ID}>
  <div class="gap-sm flex items-start justify-between">
    <!-- bind: keep — heading is a $state single ref; focused on mount -->
    <h2 id={headingId} tabindex="-1" bind:this={heading} data-testid="{TEST_ID}-heading">
      {t('adminApp.pendingTasks.result.heading')}
    </h2>
    {#if onDismiss}
      <Button
        type="button"
        variant="icon"
        icon="close"
        text={t('adminApp.components.statusBanner.dismiss')}
        onclick={onDismiss}
        class="-my-sm"
        data-testid="{TEST_ID}-dismiss" />
    {/if}
  </div>
  {#if noticeFailed}
    <p class="text-warning" data-testid="{TEST_ID}-notice-failed">{t('adminApp.pendingTasks.result.noticeFailed')}</p>
  {/if}
  <ul class="ps-md list-disc">
    {#each lines as line (line.key)}
      <li class={line.done ? '' : 'text-error'} data-testid="{TEST_ID}-row">
        <span class="font-bold">{line.subject}</span>
        <span>{line.outcome}</span>
      </li>
    {/each}
  </ul>
</section>
