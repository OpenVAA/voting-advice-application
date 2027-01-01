<!--@component

# Bookmarks export

Buttons with which the voter takes the list of their bookmarks along as text: the clipboard and an email link. Where they do not fit side by side, as on a phone, they are behind one button that opens a menu. Nothing is sent by the application.

When the entities do not all fit in the email's link, it ends with how many are left out, and a sentence by the buttons says so.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `groups`: The bookmarked entities to write out.
- Any valid attributes of a `<section>` element.

### Tracking events

- `bookmarks_export`: Dispatched when the list has been copied or the email link pressed.

### Usage

```tsx
<BookmarksExport {groups} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { Menu } from '#lib/components/menu/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { bookmarksEmail, bookmarksText, countBookmarks } from '#lib/utils/bookmarks.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { page } from '$app/state';
  import type { EventAttributes } from '#lib/analytics/events.schema.ts';
  import type { MenuItem } from '#lib/components/menu/index.ts';
  import type { BookmarksExportProps } from './BookmarksExport.type';

  let { groups, ...restProps }: BookmarksExportProps = $props();

  const { t, track } = getVoterContext();

  let status = $state('');
  const announcer = createLiveAnnouncer();

  const heading = $derived(t('bookmarks.export.subject', { appName: t('dynamic.appName') }));
  const list = $derived({ groups, heading, origin: page.url.origin, t });
  const email = $derived(bookmarksEmail(list));

  type Method = EventAttributes<'bookmarks_export'>['method'];

  const ways = $derived<Array<MenuItem & { id: Method }>>([
    { id: 'copy', text: t('bookmarks.export.copy'), icon: 'copy' },
    { id: 'email', text: t('bookmarks.export.email'), icon: 'mail', href: email.href }
  ]);

  function take(method: Method): void {
    if (method === 'copy') void copy();
    else report(method);
  }

  function report(method: Method): void {
    track('bookmarks_export', { method, numBookmarks: countBookmarks(groups) });
  }

  function announce(message: string): void {
    status = message;
    announcer.announce(message);
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(bookmarksText(list));
    } catch {
      announce(t('bookmarks.export.copyFailed'));
      return;
    }
    announce(t('bookmarks.export.copied'));
    report('copy');
  }
</script>

<section
  aria-label={t('bookmarks.export.open')}
  data-testid="bookmarks-export"
  {...concatClass(restProps, 'w-full @container')}>
  <div class="hidden flex-wrap justify-center @min-[29rem]:flex">
    {#each ways as { id, text, icon, href } (id)}
      <Button {href} onclick={() => take(id)} {icon} {text} data-testid="bookmarks-{id}" />
    {/each}
  </div>
  <Menu
    label={t('bookmarks.export.open')}
    items={ways}
    align="center"
    onSelect={({ id }) => take(id)}
    class="mx-auto w-fit @min-[29rem]:hidden">
    {#snippet trigger(attributes)}
      <Button icon="share" text={t('bookmarks.export.open')} data-testid="bookmarks-export-open" {...attributes} />
    {/snippet}
  </Menu>
  <p aria-hidden="true" class="text-secondary text-center text-sm empty:hidden">{status}</p>
  <p class="sr-only" role="status" data-testid="bookmarks-export-status">{announcer.message}</p>
  {#if email.truncated}
    <p class="text-secondary text-center text-sm">{t('bookmarks.export.truncated')}</p>
  {/if}
</section>
