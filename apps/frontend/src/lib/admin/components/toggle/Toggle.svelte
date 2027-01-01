<!--@component

# Toggle

A yes-or-no setting of an Admin form as a switch: the shared boolean `Input`, which can ask before it is turned.

- With `confirmOff` it asks before it is turned off, with `confirmOn` before it is turned on. Until the answer it stays as it was, and Cancel leaves it so.
- The question asked before a switch is turned off is marked destructive.

### Properties

- `label`: the switch's label.
- `info`: a sentence that explains it, behind the info button.
- `checked`: whether it is on. Bindable.
- `confirmOff`, `confirmOn`: the questions, each `{ title, body, action }`.
- `name`: the name it is sent under in a form.
- `disabled`: whether it cannot be turned.
- `onShadedBg`: whether it stands on a shaded background. Default: `false`
- `onChange`: called with the new state once it has turned.
- Any valid attributes of the control. With a `data-testid`, the question's text carries `<data-testid>-question`.

### Usage

```tsx
<Toggle
  label={t('adminApp.contestants.fields.confirmed')}
  bind:checked={confirmed}
  confirmOff={{ title: t('…title'), body: t('…body'), action: t('…action') }} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Input } from '#lib/components/input/index.ts';
  import { ConfirmDialog } from '../dialog';
  import type { ToggleProps, ToggleQuestion } from './Toggle.type';

  const uid = $props.id();

  let {
    label,
    info,
    checked = $bindable(),
    confirmOff,
    confirmOn,
    id: givenId,
    onChange,
    ...restProps
  }: ToggleProps = $props();

  const id = $derived(givenId ?? uid);
  const testId = $derived(restProps['data-testid' as keyof typeof restProps] as string | undefined);

  let dialog = $state<ConfirmDialog | undefined>();
  /** The question last asked. It stays while its dialog closes. */
  let question = $state.raw<ToggleQuestion>();
  let asksToTurnOff = $state(false);

  function turn(on: boolean): void {
    checked = on;
    onChange?.(on);
  }

  async function handleChange(next: boolean | null | undefined): Promise<void> {
    question = checked ? confirmOff : confirmOn;
    if (!question) return turn(!!next);
    asksToTurnOff = checked;
    // The control has turned already: it is put back until the answer.
    await tick();
    const control = document.getElementById(id);
    if (control instanceof HTMLInputElement) control.checked = checked;
    dialog?.openModal();
  }
</script>

<Input {...restProps} type="boolean" role="switch" {id} {label} {info} bind:value={() => checked, handleChange} />
{#if question}
  <!-- bind: keep — dialog is a $state single ref; opened when the switch is turned -->
  <ConfirmDialog
    bind:this={dialog}
    destructive={asksToTurnOff}
    title={question.title}
    confirmLabel={question.action}
    onConfirm={() => turn(!asksToTurnOff)}>
    <p data-testid={testId && `${testId}-question`}>{question.body}</p>
  </ConfirmDialog>
{/if}
