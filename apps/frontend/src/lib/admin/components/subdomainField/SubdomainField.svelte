<!--@component

# Subdomain field

The field for a project's subdomain, named `subdomain`: the zone is shown greyed out after what is typed, and while the reader types a status below says whether the host is free. The check reserves nothing, so the form's action still decides.

- With `suggestFrom`, the field follows that name until the reader types a subdomain of their own. A suggestion that is taken or reserved gets a number.
- The refusal in `error` is shown in place of the status while the field holds the subdomain it was about.

### Properties

- `zone`: The zone the subdomain lies under, null on a deployment without one, where nothing is checked.
- `checkAction`: The name of the page's form action that answers `{ availability }` for the posted `subdomain`.
- `checkFields`: Further fields to post with each check.
- `suggestFrom`: The name a subdomain is suggested from.
- `label`: The label of the field. Default: `t('adminApp.common.subdomain.label')`
- `value`: What is typed. Bindable.
- `error`: Why the subdomain was refused when the form was sent.
- `refusedValue`: The subdomain `error` is about, as the form was sent with it. Give it, so that a second refusal with the same text for another subdomain is shown too. Default: what the field held when `error` last changed
- `data-testid`: The test id of the control; the status has it with `-status` after it.

### Usage

```tsx
<SubdomainField zone={data.tenantZone} checkAction="checkSubdomain" suggestFrom={name} error={errorOf('subdomain')} refusedValue={form?.values?.subdomain} />
```
-->

<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { MAX_LABEL_LENGTH, numberedLabel, subdomainLabelOf } from './subdomainLabel';
  import type { SubdomainAvailability } from '#lib/api/adminWriter.ts';
  import type { SubdomainFieldProps } from './SubdomainField.type';

  let {
    zone,
    checkAction,
    checkFields = {},
    suggestFrom = '',
    label,
    value = $bindable(''),
    error,
    refusedValue,
    'data-testid': testId
  }: SubdomainFieldProps = $props();

  const { t } = getAppContext();
  const uid = $props.id();

  /** How long typing must pause before the subdomain is checked. */
  const CHECK_DELAY_MS = 400;
  /** The last number a suggestion that is not free is tried with. */
  const LAST_NUMBER = 5;

  type Answer = { host: string; availability: Exclude<SubdomainAvailability, 'no-tenant-zone'> };

  let answer = $state<Answer | null>(null);
  /** What the field was last filled with here, and not by the reader. */
  let suggested = '';
  /** What the field held when `error` last changed. */
  let valueAtError = $state(untrack(() => value));
  let latestCheck = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    void error;
    valueAtError = untrack(() => value);
  });

  const shownError = $derived(
    error && normalized(value) === normalized(refusedValue ?? valueAtError) ? error : undefined
  );

  $effect(() => {
    const base = subdomainLabelOf(suggestFrom);
    untrack(() => {
      if (value !== '' && value !== suggested) return;
      if (value === '' && !base) return;
      value = suggested = base;
      scheduleCheck(base);
    });
  });

  onDestroy(cancelCheck);

  /** The subdomain as it is checked and stored. */
  function normalized(subdomain: string): string {
    return subdomain.trim().toLowerCase();
  }

  function cancelCheck(): void {
    clearTimeout(timer);
    latestCheck++;
  }

  /** Checks what is in the field once typing pauses; `base` is the suggestion it holds, when it holds one. */
  function scheduleCheck(base?: string): void {
    cancelCheck();
    answer = null;
    if (zone && value.trim()) timer = setTimeout(() => check(base), CHECK_DELAY_MS);
  }

  async function check(base?: string, number = 1): Promise<void> {
    const run = ++latestCheck;
    const subdomain = normalized(value);
    const result = await postAction(checkAction, { ...checkFields, subdomain });
    if (run !== latestCheck || result?.type !== 'success') return;
    const availability = result.data?.availability as SubdomainAvailability;
    if (availability === 'no-tenant-zone') return;
    if (base && number < LAST_NUMBER && (availability === 'host-taken' || availability === 'reserved-label')) {
      value = suggested = numberedLabel(base, number + 1);
      return check(base, number + 1);
    }
    answer = { host: `${subdomain}.${zone}`, availability };
  }
</script>

<div class="gap-xs flex w-full flex-col">
  <FormField
    type="text"
    name="subdomain"
    label={label ?? t('adminApp.common.subdomain.label')}
    hint={t('adminApp.common.subdomain.hint')}
    suffix={zone ? `.${zone}` : undefined}
    error={shownError}
    bind:value
    oninput={() => scheduleCheck()}
    required
    maxlength={MAX_LABEL_LENGTH}
    autocapitalize="none"
    autocomplete="off"
    spellcheck={false}
    aria-describedby="{uid}-status"
    data-testid={testId} />
  <p
    id="{uid}-status"
    role="status"
    class={['text-sm wrap-anywhere', answer && answer.availability !== 'available' && 'text-warning']}
    data-testid={testId && `${testId}-status`}>
    {#if answer && !shownError}{t(`adminApp.common.subdomain.${answer.availability}`, { host: answer.host })}{/if}
  </p>
</div>
