<!--@component

# Copyable value

A value the admin hands on, such as a sign-in link or a registration code: a labelled read-only field that selects its text on focus, a Copy button, and a polite status saying that the value was copied or that copying failed.

### Properties

- `label`: the field's label.
- `value`: the value to show and copy.
- `copiedText`: what the status says once the value is copied.
- `id`: the field's id. Default: an id of the component's own.
- `aria-describedby`: the ids of the elements that describe the field, besides its label.
- `data-testid`: the prefix of the parts' test ids: `-value` on the field, `-copy` on the button, `-status` on the status.
- Any valid attributes of a `<div>` element

### Usage

```tsx
<CopyableValue label="Registration code" value={code} copiedText="The code was copied." data-testid="issued-code" />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { CopyableValueProps } from './CopyableValue.type';

  const uid = $props.id();

  let {
    label,
    value,
    copiedText,
    id = `${uid}-value`,
    'aria-describedby': describedBy,
    'data-testid': testId,
    ...restProps
  }: CopyableValueProps = $props();

  const { t } = getAppContext();

  /** The value the status speaks of, and whether copying it failed. */
  let copyResult = $state<{ value: string; failed: boolean } | null>(null);

  function part(name: string): string | undefined {
    return testId ? `${testId}-${name}` : undefined;
  }

  async function copy(): Promise<void> {
    const copying = value;
    try {
      await navigator.clipboard.writeText(copying);
      copyResult = { value: copying, failed: false };
    } catch {
      copyResult = { value: copying, failed: true };
    }
  }
</script>

<div {...concatClass(restProps, 'gap-sm flex flex-col')}>
  <label for={id} class="font-bold">{label}</label>
  <input
    {id}
    type="text"
    readonly
    {value}
    class="input input-bordered w-full font-mono"
    aria-describedby={describedBy}
    onfocus={(event) => event.currentTarget.select()}
    data-testid={part('value')} />
  <p aria-live="polite" data-testid={part('status')}>
    {#if copyResult?.value === value}
      {#if copyResult.failed}
        <span class="text-error">{t('adminApp.contestants.refusals.failure')}</span>
      {:else}
        {copiedText}
      {/if}
    {/if}
  </p>
  <Button
    text={t('adminApp.contestants.actions.copy')}
    onclick={copy}
    type="button"
    class="w-auto self-start"
    data-testid={part('copy')} />
</div>
