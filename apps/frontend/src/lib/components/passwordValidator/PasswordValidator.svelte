<!--
@component Component for real-time password validation UI.
Password is validated against rules defined in `passwordValidation.ts`.

A progress bar is shown that indicates the share of completed positive rules, which serves as the password's strength.
The progress bar is colored based on the validation state.

There are two types of rules:
- Positive rules: These are qualities of a good password, and their status is always shown in the UI.
Enforced positive rules must be met for the password to be valid; the others only add to its strength and are listed under a "Stronger with:" label.
Completed positive rules are shown in a different color.
- Negative rules: These are rules that are used to prevent bad password practises.
These can be either enforced or non-enforced. Negative rules are shown if they are violated.

Due to the use of debounced validation, the component will only update after a delay when the user stops typing.
Therefore, the validity should be also checked on form submit as well and on the server side for security reasons.

The password must also not contain a word of the application's name (`dynamic.appName`) or of the product's own list.

### Dynamic component

Accesses validation functions from `#lib/utils/password-validation/passwordValidation.ts`.

### Properties

- `password`: The password to validate.
- `username`: The username used to prevent the password from being too similar. Default: `''`

The password must also not contain a word of the application's name (`dynamic.appName`) or of the product's own list.
- `validPassword`: Bindable: Whether the password is valid.
- `id`: The id of the rule list, for a password field to name in its `aria-describedby`. @default a per-instance id from `$props.id()`
- Any valid attributes of a `<div>` element

### Accessibility

- Each rule is preceded by a visually hidden word saying whether it is met, and a met rule also shows a check icon, so its state is not told by colour and weight alone.
- The ✘ before a violated rule is hidden from assistive technology.
- The strength bar is named by its `aria-label`.

### Usage

When using this component, the `validPassword` property should be bound to a boolean variable that is used to enable/disable the submit button.
`password` and `username` should be given as props.

```tsx
<PasswordValidator bind:validPassword={validPassword} password={password} username={username} />
```
-->

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/assertTranslationKey.ts';
  import { minPasswordLength, validatePasswordDetails } from '#lib/utils/password-validation/passwordValidation.ts';
  import type { ValidationDetail } from '#lib/utils/password-validation/passwordValidation.ts';
  import type { PasswordValidatorProps } from './PasswordValidator.type';

  const uid = $props.id();

  let {
    id = uid,
    password = '',
    username = '',
    validPassword = $bindable(false),
    ..._restProps
  }: PasswordValidatorProps = $props();

  const { t } = getComponentContext();

  // Perform debounced validation, validation status is updated after a delay when the user stops typing
  let validationDetails: Record<string, ValidationDetail> = $state({});
  let timeout: NodeJS.Timeout;

  $effect(() => {
    // Track password and username so the effect re-runs when they change
    const _password = password;
    const _username = username;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      const { details, status } = validatePasswordDetails(_password, _username, [t('dynamic.appName')]);
      validationDetails = details;
      validPassword = status;

      // Localize validation messages
      for (const key in validationDetails) {
        validationDetails[key].message = t(assertTranslationKey(validationDetails[key].message), {
          minPasswordLength
        });
      }
    }, 200);
  });

  onDestroy(() => {
    clearTimeout(timeout);
  });

  // Add animation to the progress bar
  const progress = new Tween(0, {
    duration: 300,
    easing: cubicOut
  });

  // Filter rules based on their type and enforcement
  function filterRules(validationDetails: Record<string, ValidationDetail>, negative: boolean, enforced: boolean) {
    if (negative) {
      // Filter negative rules based on enforcement
      return Object.values(validationDetails).filter(
        (rule) => rule.negative && !rule.status && (enforced ? rule.enforced : !rule.enforced)
      );
    } else {
      return Object.values(validationDetails).filter((rule) => !rule.negative);
    }
  }

  const validationRules = $derived(filterRules(validationDetails, false, false));
  const requiredRules = $derived(validationRules.filter((rule) => rule.enforced));
  const strengthRules = $derived(validationRules.filter((rule) => !rule.enforced));
  const negativeEnforcedRules = $derived(filterRules(validationDetails, true, true));
  const negativeNonEnforcedRules = $derived(filterRules(validationDetails, true, false));

  // The completed share of the positive rules. This is a pure function of `validationRules`, so it is derived rather than pushed by an effect, and `validationRules` is read directly inside the derived's tracking scope.
  const completedRuleRatio = $derived.by(() => {
    const completedRules = validationRules.filter((rule) => rule.status).length;
    return completedRules === 0 ? 0 : completedRules / validationRules.length;
  });

  // Pushing the target into the tween stays an effect: animating the bar is a genuine side effect, and a derived produces a value rather than driving an animation.
  $effect(() => {
    progress.target = completedRuleRatio;
  });
</script>

{#snippet ruleText(rule: ValidationDetail)}
  {#if rule.status}
    <span class="sr-only">{t('components.passwordValidator.met')}</span>
    <Icon name="check" size="sm" color="primary" />
    <span class="text-primary font-bold">{rule.message}</span>
  {:else}
    <span class="sr-only">{t('components.passwordValidator.notMet')}</span>
    {rule.message}
  {/if}
{/snippet}

<div class="m-sm flex w-full flex-col">
  <ul {id} class="m-sm items-start">
    <!-- Show each validation rule and its state, completed rules are shown in a different color -->
    {#each requiredRules as rule}
      <li>
        {@render ruleText(rule)}
      </li>
    {/each}

    <!-- The rules that only add to the strength, under a label that says they are not required -->
    {#if strengthRules.length > 0}
      <li>
        {t('contestantApp.register.passwordValidation.strongerWith')}
        <ul class="ms-md" data-testid="password-validator-strength-rules">
          {#each strengthRules as rule}
            <li>
              {@render ruleText(rule)}
            </li>
          {/each}
        </ul>
      </li>
    {/if}

    <!-- Show negative rules if they are violated -->
    {#each Object.values(negativeEnforcedRules) as rule}
      <li class="text-error">
        <span class="sr-only">{t('components.passwordValidator.notMet')}</span>
        <span aria-hidden="true">✘</span>
        {rule.message}
      </li>
    {/each}

    {#each Object.values(negativeNonEnforcedRules) as rule}
      <li class="text-error">
        <span class="sr-only">{t('components.passwordValidator.notMet')}</span>
        <span aria-hidden="true">✘</span>
        {rule.message}
      </li>
    {/each}
  </ul>

  <!-- Display the progress bar in a different color based on validation state -->
  {#if validPassword}
    <progress
      class="progress progress-primary"
      value={progress.current}
      aria-label={t('components.passwordValidator.strength')}></progress>
  {:else if negativeEnforcedRules.length > 0}
    <progress
      class="progress progress-error"
      value={progress.current}
      aria-label={t('components.passwordValidator.strength')}></progress>
  {:else}
    <progress
      class="progress progress-secondary"
      value={progress.current}
      aria-label={t('components.passwordValidator.strength')}></progress>
  {/if}
</div>
