<!--@component

# Decided notice

A decision of the administrators on something an entity asked for: the sentence that says what was decided, the administrator's reason as text when there is one, and Dismiss.

- The reason wraps anywhere and keeps its line breaks, so a long address or a reason of several lines stays within the card.
- Dismiss is rendered only while the user may dismiss the notice. It is disabled while any dismissal runs and shows that it is loading while this one does.
- A failed dismissal is said in an assertive live region that is rendered throughout, so the sentence is announced when it appears.

### Properties

- `message`: the sentence that says what was decided.
- `reason`: the administrator's reason. @default undefined
- `reasonLabel`: the label of the reason.
- `dismissText`: the text of Dismiss.
- `canDismiss`: whether Dismiss is rendered.
- `dismissing`: whether any dismissal is running.
- `loading`: whether the dismissal of this notice is running.
- `onDismiss`: called on a press of Dismiss.
- `failure`: the sentence that says the dismissal failed. @default undefined
- `testIdPrefix`: the prefix of the test ids `-reason`, `-dismiss` and `-dismiss-failed`.
- Any valid attributes of a `<div>` element, such as the card's background as `class`.

### Usage

```tsx
<DecidedNotice
  message={t('contestantApp.basicInfo.nameRequest.approved', { names })}
  reason={notice.reason}
  reasonLabel={t('contestantApp.basicInfo.nameRequest.reasonLabel')}
  dismissText={t('contestantApp.basicInfo.nameRequest.dismiss')}
  canDismiss={!actAs}
  dismissing={!!notices.dismissing}
  loading={notices.dismissing === notice.id}
  onDismiss={() => notices.dismiss(notice.id)}
  testIdPrefix="profile-name-request"
  class="bg-base-100"
  data-testid="profile-name-request-notice" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { DecidedNoticeProps } from './DecidedNotice.type';

  let {
    message,
    reason,
    reasonLabel,
    dismissText,
    canDismiss,
    dismissing,
    loading,
    onDismiss,
    failure,
    testIdPrefix,
    ...restProps
  }: DecidedNoticeProps = $props();
</script>

<div {...concatClass(restProps, 'p-md gap-sm flex w-full flex-col rounded-md')}>
  <p>{message}</p>
  {#if reason}
    <dl>
      <dt class="font-bold">{reasonLabel}</dt>
      <dd class="wrap-anywhere whitespace-pre-line" data-testid="{testIdPrefix}-reason">{reason}</dd>
    </dl>
  {/if}
  {#if canDismiss}
    <Button
      type="button"
      text={dismissText}
      disabled={dismissing}
      {loading}
      onclick={onDismiss}
      class="self-end"
      data-testid="{testIdPrefix}-dismiss" />
  {/if}
  <LiveErrorMessage message={failure} collapseGap="sm" data-testid="{testIdPrefix}-dismiss-failed" />
</div>
