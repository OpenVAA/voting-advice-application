<!--
@component Show the terms of use along with a checkbox for accepting them.

### Dynamic component

Accesses `ContestantContext`.

### Properties

- `termsAccepted`: Bindable: Whether the terms are accepted. Default: `false`
- `focus`: Function to set focus to the checkbox that accepts the terms, called through `bind:this`.
- Any valid attributes of a `<section>` element

### Usage

```tsx
<script lang="ts">
  let termsAccepted: boolean;
</script>
<TermsOfUseForm bind:termsAccepted/>
```
-->

<script lang="ts">
  import { Expander } from '#lib/components/expander/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { TermsOfUse } from '.';
  import type { TermsOfUseFormProps } from './TermsOfUseForm.type';

  let { termsAccepted = $bindable(false), ...restProps }: TermsOfUseFormProps = $props();

  let checkbox: HTMLInputElement | undefined = $state();

  /**
   * Move focus to the checkbox that accepts the terms.
   */
  export function focus(): void {
    checkbox?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();
</script>

<section {...concatClass(restProps, 'flex flex-col items-center')}>
  <div class="mb-lg text-center" lang={overrideLang('dynamic.contestantAppPrivacy.consent.ingress')}>
    {@html sanitizeHtml(t('dynamic.contestantAppPrivacy.consent.ingress'))}
  </div>
  <Expander title={t('dynamic.contestantAppPrivacy.consent.title')} contentClass="prose bg-base-100 rounded-lg">
    <div class="m-lg">
      <TermsOfUse />
    </div>
  </Expander>
  <label class="label mb-md mt-sm gap-sm cursor-pointer justify-start self-stretch !p-0">
    <!-- bind: keep — two-way DOM checkbox; termsAccepted is $bindable(false), and checkbox is the $state ref `focus` moves to. Bind placed AFTER type= for symmetry with QuestionChoices.svelte. -->
    <input
      type="checkbox"
      class="checkbox"
      name="termsAccepted"
      bind:this={checkbox}
      bind:checked={termsAccepted}
      data-testid="terms-checkbox" />
    <span lang={overrideLang('dynamic.contestantAppPrivacy.consent.acceptLabel')}
      >{t('dynamic.contestantAppPrivacy.consent.acceptLabel')}</span>
  </label>
</section>
