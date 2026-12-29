<!--@component

# Date field

A labelled date without a time, typed part by part or chosen from a calendar.

- The parts are in the order of the current locale, and the calendar's month and weekday names and its first weekday follow it.
- The value is a plain `YYYY-MM-DD` string, so no time zone can move the date. It is empty until every part is filled.
- The date is posted under `name` by a hidden input. A change dispatches a bubbling `change` event from the field, so that a form can tell it has been edited.
- The calendar opens above a modal dialog that holds the field, and Escape closes the calendar alone.

### Properties

- `label`: the visible label.
- `value`: the date as `YYYY-MM-DD`, or an empty string, bindable.
- `onChange`: called with the new date.
- `name`: the name the date is posted under.
- `min`, `max`: the first and last date that can be chosen.
- `hint`, `error`: the sentences below the control.
- `required`, `disabled`: whether the field must be filled, and whether it cannot be used. Default: `false`
- `id`: the id of the first editable part.
- Any valid attributes of a `<div>` element, given to the wrapper.

### Keyboard

- In a part, digits fill it and the up and down arrows change it; left and right move between the parts.
- In the calendar, the arrows move by a day or a week and Enter chooses.

### Usage

```tsx
<DateField label={t('adminApp.elections.date')} name="electionDate" required bind:value={electionDate} />
```
-->

<script lang="ts">
  import { parseDate } from '@internationalized/date';
  import { DatePicker } from 'bits-ui';
  import { tick } from 'svelte';
  import { Icon } from '#lib/components/icon/index.ts';
  import { fieldClass, labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { localizeAnnouncement } from './localizeAnnouncement';
  import { FieldMessages, RequiredMark } from '../formField';
  import { closeOnEscape, POPUP_CLASS, POPUP_CONTENT_PROPS, popupTarget } from '../popup';
  import type { DateValue } from '@internationalized/date';
  import type { DateFieldProps } from './DateField.type';

  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();

  let {
    label,
    value = $bindable(''),
    onChange,
    name,
    min,
    max,
    hint,
    error,
    required = false,
    disabled = false,
    id = uid,
    ...restProps
  }: DateFieldProps = $props();

  /** What the library announces before a date chosen in the calendar. */
  const SELECTED = 'Selected Date: ';

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);
  const describedBy = $derived(idRefs(hint ? hintId : undefined, error ? errorId : undefined));

  let open = $state(false);
  let container = $state<HTMLElement>();
  /** The month the calendar shows and the parts take their placeholders from. */
  let placeholder = $state<DateValue>();

  const date = $derived(toDate(value));
  const partNames = $derived(new Intl.DisplayNames([ctx.locale], { type: 'dateTimeField' }));

  closeOnEscape(
    () => open,
    () => (open = false)
  );

  /** The date of an ISO text, or undefined for an empty or malformed one. */
  function toDate(iso: string | undefined): DateValue | undefined {
    if (!iso) return undefined;
    try {
      return parseDate(iso);
    } catch {
      return undefined;
    }
  }

  function commit(next: DateValue | undefined): void {
    // The library has just announced a day chosen in the calendar, also when it is the same day.
    localizeAnnouncement(announcementText);
    const iso = next?.toString() ?? '';
    if (iso === value) return;
    value = iso;
    onChange?.(iso);
    // The hidden input must hold the new value before the form reads it.
    tick().then(() => container?.dispatchEvent(new Event('change', { bubbles: true })));
  }

  function clear(): void {
    commit(undefined);
    document.getElementById(id)?.focus();
  }

  /** An announcement of the library with its English words replaced. */
  function announcementText(text: string): string {
    if (!text.startsWith(SELECTED)) return text;
    return t('adminApp.components.dateField.selected', { date: text.slice(SELECTED.length) });
  }

  /** The attributes of an editable part, with the library's English names replaced. */
  function partAttributes(part: string, props: Record<string, unknown>): Record<string, unknown> {
    if (part === 'literal') return props;
    return {
      ...props,
      'aria-label': partNames.of(part as Intl.DateTimeFormatPartTypes) ?? part,
      'aria-valuetext':
        props['aria-valuetext'] === 'Empty' ? t('adminApp.components.dateField.empty') : props['aria-valuetext'],
      'aria-describedby': describedBy,
      'aria-invalid': error ? 'true' : props['aria-invalid'],
      'aria-required': required ? 'true' : undefined
    };
  }

  const iconButtonClass = 'btn btn-ghost min-h-touch min-w-touch text-primary h-auto p-0';
</script>

<div {...concatClass(restProps, 'flex flex-col')} bind:this={container}>
  <DatePicker.Root
    bind:open
    bind:value={() => date, commit}
    bind:placeholder
    locale={ctx.locale}
    granularity="day"
    weekdayFormat="short"
    calendarLabel={label}
    minValue={toDate(min)}
    maxValue={toDate(max)}
    preventDeselect
    fixedWeeks
    {required}
    {disabled}>
    <DatePicker.Label class={cn(labelClass, required && !value && 'text-warning')}>
      {label}
      {#if required && !value}<RequiredMark />{/if}
    </DatePicker.Label>
    <DatePicker.Input class={cn(fieldClass, 'max-w-[20rem] gap-0 pe-0')}>
      {#snippet children({ segments })}
        {@const firstPart = segments.find(({ part }) => part !== 'literal')?.part}
        {#each segments as { part, value: text }, index (index)}
          <DatePicker.Segment {part} {...part === firstPart ? { id } : {}}>
            {#snippet child({ props })}
              <span
                {...partAttributes(part, props)}
                class={part === 'literal'
                  ? 'text-secondary whitespace-pre'
                  : 'focus:bg-base-300 focus:outline-primary rounded-sm px-2 focus:outline-2'}>{text}</span>
            {/snippet}
          </DatePicker.Segment>
        {/each}
        <span class="ms-auto flex">
          {#if value && !required && !disabled}
            <button
              type="button"
              class={iconButtonClass}
              aria-label={t('adminApp.components.dateField.clear', { field: label })}
              onclick={clear}>
              <Icon name="close" size="sm" />
            </button>
          {/if}
          <DatePicker.Trigger
            class={iconButtonClass}
            aria-label={t('adminApp.components.dateField.open', { field: label })}>
            <Icon name="calendar" />
          </DatePicker.Trigger>
        </span>
      {/snippet}
    </DatePicker.Input>
    <DatePicker.Portal to={popupTarget(container)}>
      <DatePicker.Content
        class={cn(POPUP_CLASS, 'p-md overflow-y-auto')}
        {...POPUP_CONTENT_PROPS}
        style="max-height: var(--bits-popover-content-available-height)"
        role="dialog"
        aria-label={label}>
        <DatePicker.Calendar>
          {#snippet children({ months, weekdays })}
            <DatePicker.Header class="flex items-center justify-between">
              <DatePicker.PrevButton
                class={iconButtonClass}
                aria-label={t('adminApp.components.dateField.previousMonth')}>
                <Icon name="previous" size="sm" />
              </DatePicker.PrevButton>
              <DatePicker.Heading class="font-bold first-letter:uppercase" />
              <DatePicker.NextButton class={iconButtonClass} aria-label={t('adminApp.components.dateField.nextMonth')}>
                <Icon name="next" size="sm" />
              </DatePicker.NextButton>
            </DatePicker.Header>
            {#each months as month (month.value.toString())}
              <DatePicker.Grid class="w-[19.25rem] max-w-full table-fixed border-collapse" aria-label={label}>
                <DatePicker.GridHead>
                  <DatePicker.GridRow>
                    {#each weekdays as weekday, index (index)}
                      <DatePicker.HeadCell class="small-info font-normal">{weekday}</DatePicker.HeadCell>
                    {/each}
                  </DatePicker.GridRow>
                </DatePicker.GridHead>
                <DatePicker.GridBody>
                  {#each month.weeks as week (week[0].toString())}
                    <DatePicker.GridRow>
                      {#each week as day (day.toString())}
                        <DatePicker.Cell date={day} month={month.value} class="p-0 text-center">
                          <DatePicker.Day
                            class="min-h-touch hover:bg-base-300 focus-visible:outline-primary data-selected:bg-primary data-selected:text-primary-content data-disabled:text-secondary flex w-full cursor-pointer items-center justify-center rounded-md focus-visible:outline-2 data-disabled:cursor-not-allowed data-outside-month:invisible data-today:font-bold data-today:underline" />
                        </DatePicker.Cell>
                      {/each}
                    </DatePicker.GridRow>
                  {/each}
                </DatePicker.GridBody>
              </DatePicker.Grid>
            {/each}
          {/snippet}
        </DatePicker.Calendar>
      </DatePicker.Content>
    </DatePicker.Portal>
  </DatePicker.Root>
  {#if name && !disabled}
    <input type="hidden" {name} value={value ?? ''} />
  {/if}
  <FieldMessages {id} {hint} {error} />
</div>
