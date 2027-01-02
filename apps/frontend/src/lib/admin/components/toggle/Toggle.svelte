<!--@component

# Toggle

A yes-or-no setting of an Admin form as a switch: the shared boolean `Input`, which can ask before it is turned.

- With `confirmOff` it asks before it is turned off. Until the answer it stays on, and Cancel leaves it so.

### Properties

- `label`: the switch's label.
- `info`: a sentence that explains it, behind the info button.
- `checked`: whether it is on. Bindable.
- `confirmOff`: the question, as `{ title, body, action }`.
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
  import type { ToggleProps } from './Toggle.type';

  const uid = $props.id();

  let { label, info, checked = $bindable(), confirmOff, id: givenId, onChange, ...restProps }: ToggleProps = $props();

  const id = $derived(givenId ?? uid);
  const testId = $derived(restProps['data-testid' as keyof typeof restProps] as string | undefined);

  let dialog = $state<ConfirmDialog | undefined>();

  function turn(on: boolean): void {
    checked = on;
    onChange?.(on);
  }

  async function handleChange(next: boolean | null | undefined): Promise<void> {
    if (!checked || !confirmOff) return turn(!!next);
    // The control has turned already: it is put back until the answer.
    await tick();
    const control = document.getElementById(id);
    if (control instanceof HTMLInputElement) control.checked = true;
    dialog?.openModal();
  }
</script>

<Input {...restProps} type="boolean" role="switch" {id} {label} {info} bind:value={() => checked, handleChange} />
{#if confirmOff}
  <!-- bind: keep — dialog is a $state single ref; opened when the switch is turned off -->
  <ConfirmDialog
    bind:this={dialog}
    destructive
    title={confirmOff.title}
    confirmLabel={confirmOff.action}
    onConfirm={() => turn(false)}>
    <p data-testid={testId && `${testId}-question`}>{confirmOff.body}</p>
  </ConfirmDialog>
{/if}
