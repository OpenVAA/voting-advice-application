<!--@component

# Support ticket details

A support ticket's message and the details sent with it, behind a disclosure named by the ticket's reference.

- The message and the resolution note are plain text with their line breaks kept. The message is marked with the language the sender used the app in, when the ticket names one.
- A reply address the sender did not confirm by signing in is marked unverified, and a ticket with none says so. A purged ticket says that its personal details were erased.
- The entity the ticket is about links to its Admin App page, when it is of a type that has one.
- The opened content has a minimum width, so a narrow table column scrolls instead of squeezing the text, and a word breaks only when it does not fit on a line of its own.

### Properties

- `row`: the ticket.
- `open`: whether the ticket is the one the address opens. It is shown open, and its summary takes the focus of the navigation.
- Any valid attributes of a `<details>` element.

The disclosure carries the test id `admin-support-details` and the ticket's id as `data-ticket-id`; its parts carry `admin-support-purged`, `-message`, `-reply`, `-signed-in`, `-entity`, `-context` and `-note`.

### Usage

```tsx
<SupportTicketDetails {row} open={row.id === data.query.ticket} />
```
-->

<script lang="ts">
  import { nameText } from '#lib/admin/pendingTasks/subject.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
  import { contextKeyLabel } from '../labels';
  import type { SupportTicketDetailsProps } from './SupportTicketDetails.type';

  let { row, open, ...restProps }: SupportTicketDetailsProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  /** The language the sender used the app in. */
  const messageLang = $derived(typeof row.context.locale === 'string' ? row.context.locale : undefined);

  /** The Admin App page of an entity, for the entity types it serves. */
  function entityHref(entityType: string, entityId: string): string | undefined {
    return isServedEntityType(entityType)
      ? getRoute.current({ route: 'AdminAppContestant', entityType, entityId })
      : undefined;
  }

  /** A context value as text: a yes or no, a list or the value itself. */
  function contextText(value: unknown): string {
    if (typeof value === 'boolean') return t(value ? 'support.details.yes' : 'support.details.no');
    if (Array.isArray(value))
      return value
        .map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item)))
        .join(', ');
    if (typeof value === 'object' && value !== null) return JSON.stringify(value);
    return String(value);
  }
</script>

<details {...restProps} data-testid="admin-support-details" data-ticket-id={row.id} {open}>
  <summary class="cursor-pointer" data-focus-on-nav={open ? '' : undefined}
    >{t('adminApp.support.details.summary', { reference: row.reference })}</summary>
  <div class="gap-sm pt-sm flex min-w-2xs flex-col wrap-anywhere">
    {#if row.purged}
      <p data-testid="admin-support-purged">{t('adminApp.support.details.purged')}</p>
    {/if}
    {#if row.message !== null}
      <div>
        <p class="font-bold">{t('adminApp.support.details.message')}</p>
        <p class="whitespace-pre-wrap" lang={messageLang} data-testid="admin-support-message">{row.message}</p>
      </div>
    {/if}
    {#if row.reply_email}
      <div data-testid="admin-support-reply">
        <p class="font-bold">{t('adminApp.support.details.replyEmail')}</p>
        <p>
          {row.reply_email}
          ({t(row.reply_verified ? 'adminApp.support.details.verified' : 'adminApp.support.details.unverified')})
        </p>
      </div>
    {:else if !row.purged}
      <p data-testid="admin-support-reply">{t('adminApp.support.details.noReply')}</p>
    {/if}
    {#if row.reporter_signed_in}
      <p data-testid="admin-support-signed-in">{t('adminApp.support.details.signedIn')}</p>
    {/if}
    {#if row.entity}
      {@const name = nameText(row.entity.name, ctx.locale, t('adminApp.pendingTasks.noName'))}
      {@const href = entityHref(row.entity.type, row.entity.id)}
      <div data-testid="admin-support-entity">
        <p class="font-bold">{t('adminApp.support.details.entity')}</p>
        <p>
          {#if href}<a class="link" {href}>{name}</a>{:else}{name}{/if}
        </p>
      </div>
    {/if}
    {#if Object.keys(row.context).length > 0}
      <div>
        <p class="font-bold">{t('adminApp.support.details.context')}</p>
        <dl class="gap-x-md grid grid-cols-[auto_1fr]" data-testid="admin-support-context">
          {#each Object.entries(row.context) as [key, value] (key)}
            {@const label = contextKeyLabel(key)}
            <dt>{label ? t(label) : key}</dt>
            <dd>{contextText(value)}</dd>
          {/each}
        </dl>
      </div>
    {/if}
    {#if row.user_agent}
      <div>
        <p class="font-bold">{t('adminApp.support.details.userAgent')}</p>
        <p>{row.user_agent}</p>
      </div>
    {/if}
    {#if row.resolution_note}
      <div>
        <p class="font-bold">{t('adminApp.support.details.note')}</p>
        <p class="whitespace-pre-wrap" data-testid="admin-support-note">{row.resolution_note}</p>
      </div>
    {/if}
  </div>
</details>
