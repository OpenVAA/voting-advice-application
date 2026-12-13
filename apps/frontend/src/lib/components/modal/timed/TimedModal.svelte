<!--
@component A modal dialog that will automatically close after a set amount of time.

The count follows the wall clock (`WallClock`): its end is the time the modal opened plus `timerDuration`, checked every second and whenever the document is shown, restored, focused or resumed again. A document that was frozen, suspended or asleep runs no timer, so on its return the count ends at once if its time has passed, rather than after the rest of it.

### Snippet Props

- `actions`: The action buttons to display.
- `children`: The content of the modal.

### Properties

- `title`: The title of the modal
- `timerDuration`: Logout timer duration in seconds. @default `30`
- `timeLeft`: Bind to this to get time left in seconds
- Any valid properties of a `<Modal>` component.

### Callbacks

- `onClose`: Callback for when the modal closes. Note that the modal may still be transitioning to `hidden`.
- `onOpen`: Callback for when the modal opens. Note that the modal may still be transitioning from `hidden`.
- `onTimeout`: Callback triggered when the count ends, once per opening. The modal stays open until a promise it returns settles, and then closes if it is still open. Note that the `onClose` callback will be triggered after this.

### Bindable functions

- `openModal`: Opens the modal
- `closeModal`: Closes the modal

### Accessibility

- The countdown bar is named by its `aria-label`, which states the seconds left.
- See the `<Modal>` component documentation for more information.

### Usage

```tsx
<script lang="ts">
  let timedModal: TimedModal;
</script>

<TimedModal
  bind:this={timedModal}
  title="Timeout modal"
  onOpen={() => console.info('Opened')}
  onClose={() => console.info('Closed')}
  onTimeout={() => console.info('Timeout!')}>
  <p>Wait for it...</p>
  {#snippet actions()}
    <Button onclick={() => timedModal.closeModal()} text="Close" variant="main"/>
  {/snippet}
</TimedModal>
```
-->

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { Tween } from 'svelte/motion';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { WallClock } from '#lib/utils/wallClock.svelte.ts';
  import Modal from '../Modal.svelte';
  import type { TimedModalProps } from './TimedModal.type';

  const DEFAULT_DURATION = 30;

  let {
    title,
    timerDuration = DEFAULT_DURATION,
    timeLeft = $bindable(Math.ceil(timerDuration ?? DEFAULT_DURATION)),
    onClose = undefined,
    onOpen = undefined,
    onTimeout = undefined,
    actions,
    children,
    ...restProps
  }: TimedModalProps = $props();

  const { t } = getComponentContext();

  let modalRef: Modal | undefined = $state(undefined);
  let isOpen = $state(false);

  /** Bind to open the modal dialog */
  export function openModal(noCallbacks?: boolean) {
    modalRef?.openModal(noCallbacks);
  }

  /** Bind to close the modal dialog */
  export function closeModal(noCallbacks?: boolean) {
    modalRef?.closeModal(noCallbacks);
  }

  /** The progress bar's animation. */
  // svelte-warning: accepted — `timerDuration` is read here only for the initial value; `startTimeout()` re-reads the prop on every start.
  // svelte-ignore state_referenced_locally
  const bar = new Tween(timerDuration, { duration: 0 });
  /** The present time, read while the count runs. */
  const clock = new WallClock();

  /** The count's end on the wall clock, in milliseconds since the epoch, while the modal is open. */
  let deadline = $state<number | undefined>(undefined);

  // End the count once its time on the wall clock has come.
  $effect(() => {
    if (deadline === undefined || clock.now < deadline) return;
    untrack(() => void endCount());
  });

  // Lower timeLeft to the whole seconds the bar shows
  $effect(() => {
    const val = bar.current;
    if (val) {
      const seconds = Math.ceil(val);
      if (seconds < (timeLeft ?? 0)) timeLeft = seconds;
    }
  });

  // Stop the count and the bar's animation when the modal is destroyed
  onDestroy(() => {
    stopTimeout();
  });

  ////////////////////////////////////////////////////////////////////
  // Events
  ////////////////////////////////////////////////////////////////////

  function handleOpen() {
    startTimeout();
    onOpen?.();
  }

  function handleClose() {
    stopTimeout();
    onClose?.();
  }

  /** Start or reset the count and the progress bar */
  function startTimeout() {
    stopChecking();
    const durationMs = (timerDuration ?? DEFAULT_DURATION) * 1000;
    timeLeft = timerDuration;
    bar.set(timerDuration, { duration: 0 }).then(() => {
      // A count stopped before this runs is not started again.
      if (deadline !== undefined) bar.set(0, { duration: durationMs });
    });
    clock.start();
    deadline = Date.now() + durationMs;
  }

  /** Stop the count and the progress bar */
  function stopTimeout() {
    stopChecking();
    bar.set(bar.current, { duration: 0 });
  }

  /** Forget the count's end, and stop reading the clock. */
  function stopChecking() {
    deadline = undefined;
    clock.stop();
  }

  /** End the count. The end is forgotten first, so a later reading of the clock ends nothing. */
  async function endCount() {
    stopChecking();
    if (!isOpen) return;
    try {
      await onTimeout?.();
    } finally {
      if (isOpen) modalRef?.closeModal();
    }
  }
</script>

<!-- bind: keep — modalRef is $state(undefined) single ref; bind:isOpen against Modal.isOpen = $bindable(false) -->
<Modal
  bind:this={modalRef}
  bind:isOpen
  onOpen={handleOpen}
  onClose={handleClose}
  {title}
  {actions}
  closeOnBackdropClick={false}
  {...restProps}>
  {@render children?.()}
  <progress
    class="progress progress-error absolute right-0 bottom-0 left-0"
    value={bar.current}
    max={timerDuration}
    aria-label={t('components.timedModal.timeLeft', { seconds: timeLeft })}></progress>
</Modal>
