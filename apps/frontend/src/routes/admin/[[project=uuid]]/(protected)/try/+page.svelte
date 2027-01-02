<!--@component
# Try the Apps Page

The way into the Voter App and the Contestant App before they are open, with the project's test candidates and parties: many added at once for the Voter App, one at a time for the Contestant App, each opened there as itself, and all removed together; and the preview links, which show the closed Voter App to somebody with no account.
-->

<script lang="ts">
  import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import {
    MAX_TEST_CONTESTANTS,
    MAX_TEST_LIST_SIZE,
    MAX_TEST_ORGANIZATIONS,
    TEST_LEVELS
  } from '#lib/admin/testContestants/testContestants.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { MAX_PREVIEW_LINK_NAME, MAX_PREVIEW_LINKS, PREVIEW_LINK_DAYS } from '#lib/preview/preview.ts';
  import { refreshAll } from '$app/navigation';
  import type { PlanFeature, ServedEntityType } from '@openvaa/app-shared';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { TestLevel } from '#lib/admin/testContestants/testContestants.ts';
  import type { PreviewLinkDays } from '#lib/api/base/adminWriter/contestants.type.ts';
  import type { CommandResult } from '#lib/commands/command.type.ts';

  const { data } = $props();

  const { t, getRoute, track } = getAppContext();
  // `commands` is a stable reference; `locale` is a reactive accessor and is read as `admin.locale`.
  const admin = getAdminContext();
  const { commands } = admin;

  let organizations = $state(3);
  let listSize = $state(2);
  let entityType = $state<ServedEntityType>('candidate');
  let level = $state<TestLevel>('info');
  let pending = $state(false);
  let status = $state<{ text: string; tone: StatusBannerTone } | undefined>();
  let removeDialog = $state<ConfirmDialog | undefined>();
  let linkName = $state('');
  let linkDays = $state<PreviewLinkDays>(7);
  /** The address of the link just made, which no later read can show again. */
  let madeLink = $state<string | undefined>();

  /** Whether the project's plan leaves out what this page adds and makes. */
  const previewsWithheld = $derived(
    data.withheldFeatures?.some((feature: PlanFeature) => feature === 'previews') === true
  );

  const tests = $derived([
    ...(data.testContestants?.organizations ?? [])
      .map(({ id, name }) => ({ id, name: translate(name, admin.locale), type: 'organization' as const }))
      .sort((a, b) => a.name.localeCompare(b.name, admin.locale)),
    ...(data.testContestants?.candidates ?? []).map(({ id, firstName, lastName }) => ({
      id,
      name: `${firstName} ${lastName}`,
      type: 'candidate' as const
    }))
  ]);

  /** The message of a reply that changed nothing. */
  function refusalOf({ data }: { type: string; data?: { type?: string } }): string {
    const reason = data?.type;
    if (reason === 'test-contestant-limit')
      return t('adminApp.tryApps.outcome.testLimit', { max: MAX_TEST_CONTESTANTS });
    if (reason === 'no-contests') return t('adminApp.tryApps.outcome.noContests');
    if (reason === 'preview-link-limit') return t('adminApp.tryApps.links.outcome.limit', { max: MAX_PREVIEW_LINKS });
    if (reason === 'feature-not-allowed') return t('adminApp.tryApps.links.outcome.notInPlan');
    if (reason === 'no-address') return t('adminApp.tryApps.links.outcome.noAddress');
    return t('adminApp.tryApps.outcome.failed');
  }

  /**
   * Call a Command, one at a time, and after a success show its message and reload the page's data.
   * @param call - Calls the Command.
   * @param done - Takes the answer and gives the message of the success.
   * @returns The message of a refusal, or `undefined` after a success and while another call is pending.
   */
  async function run<TData>(
    call: () => Promise<CommandResult<TData, { type: string }>>,
    done: (data: TData) => string
  ): Promise<string | undefined> {
    if (pending) return undefined;
    pending = true;
    const result = await call();
    let refusal: string | undefined;
    if (result.type === 'success') {
      status = { text: done(result.data), tone: 'success' };
      await refreshAll();
    } else {
      refusal = refusalOf(result);
    }
    pending = false;
    return refusal;
  }

  function showRefusal(refusal: string | undefined): void {
    if (refusal !== undefined) status = { text: refusal, tone: 'error' };
  }

  async function add(
    call: () => Promise<CommandResult<{ organizations: number; candidates: number }, { type: string }>>
  ): Promise<void> {
    showRefusal(
      await run(call, ({ organizations, candidates }) => {
        track('adminTestContestants_added', { organizations, candidates });
        return [
          organizations > 0 && t('adminApp.tryApps.outcome.addedOrganizations', { count: organizations }),
          candidates > 0 && t('adminApp.tryApps.outcome.addedCandidates', { count: candidates })
        ]
          .filter(Boolean)
          .join(' ');
      })
    );
  }

  async function makeLink(): Promise<void> {
    if (linkName.trim() === '') return;
    const days = linkDays;
    showRefusal(
      await run(
        () => commands.createPreviewLink({ name: linkName, days }),
        ({ href }) => {
          track('adminPreviewLink_made', { days });
          madeLink = href;
          linkName = '';
          return t('adminApp.tryApps.links.created');
        }
      )
    );
  }

  async function copyLink(): Promise<void> {
    if (madeLink === undefined) return;
    try {
      await navigator.clipboard.writeText(madeLink);
      status = { text: t('adminApp.tryApps.links.copied'), tone: 'success' };
    } catch {
      status = { text: t('adminApp.tryApps.links.copyFailed'), tone: 'error' };
    }
  }

  async function withdrawLink(id: string): Promise<void> {
    showRefusal(
      await run(
        () => commands.removePreviewLink({ id }),
        () => t('adminApp.tryApps.links.outcome.withdrawn')
      )
    );
    if (data.links?.some((link) => link.id === id)) return;
    // The row went with the button that had focus.
    await tick();
    document.getElementById('admin-try-links')?.focus();
  }

  function removeAll(): Promise<string | undefined> {
    return run(
      () => commands.removeTestContestants({}),
      ({ removed }) => t('adminApp.tryApps.outcome.removed', { count: removed })
    );
  }
</script>

<AdminPage title={t('adminApp.tryApps.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.tryApps.ingress')}</p>
  {/snippet}

  <PlanNotice features={['previews']} />

  <StatusBanner
    mode="live"
    tone={status?.tone ?? 'success'}
    message={status?.text ?? ''}
    dismissKey={status}
    data-testid="admin-try-status" />

  <div class="page-wide gap-md mx-auto flex w-full max-w-5xl flex-wrap items-start justify-center">
    <section
      class="bg-base-200 gap-md px-lg py-lg flex max-w-full flex-[1_1_24rem] flex-col rounded-lg"
      aria-labelledby="admin-try-voter"
      data-testid="admin-try-voter">
      <h2 id="admin-try-voter" class="text-lg font-bold">{t('adminApp.tryApps.voter.title')}</h2>
      <p>{t('adminApp.tryApps.voter.text')}</p>
      {#if data.voterAppHref}
        <!-- Another document: the address may be on the project's own host, and the entry redirects. -->
        <Button
          class="w-auto self-start"
          href={data.voterAppHref}
          data-sveltekit-reload
          text={t('adminApp.tryApps.voter.open')}
          icon="show"
          data-testid="admin-try-open-voter" />
      {:else}
        <p class="small-info">{t('adminApp.tryApps.voter.noAddress')}</p>
      {/if}
      <form
        class="gap-md border-base-300 pt-md flex flex-col border-t"
        onsubmit={(event) => {
          event.preventDefault();
          add(() => commands.addTestContestants({ organizations, listSize }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.many.title')}</h3>
        <p>{t('adminApp.tryApps.many.text')}</p>
        <Input
          type="number"
          label={t('adminApp.tryApps.many.parties')}
          min={0}
          max={MAX_TEST_ORGANIZATIONS}
          value={organizations}
          onChange={(value) => (organizations = typeof value === 'number' ? value : 0)}
          data-testid="admin-try-parties" />
        <Input
          type="number"
          label={t('adminApp.tryApps.many.listSize')}
          min={0}
          max={MAX_TEST_LIST_SIZE}
          value={listSize}
          onChange={(value) => (listSize = typeof value === 'number' ? value : 0)}
          data-testid="admin-try-list-size" />
        <Button
          type="submit"
          variant="main"
          class="w-auto self-start"
          loading={pending}
          disabled={previewsWithheld}
          text={t('adminApp.tryApps.many.submit')}
          data-testid="admin-try-add-many" />
      </form>
    </section>

    <section
      class="bg-base-200 gap-md px-lg py-lg flex max-w-full flex-[1_1_24rem] flex-col rounded-lg"
      aria-labelledby="admin-try-contestant"
      data-testid="admin-try-contestant">
      <h2 id="admin-try-contestant" class="text-lg font-bold">{t('adminApp.tryApps.contestant.title')}</h2>
      <p>{t('adminApp.tryApps.contestant.text')}</p>
      <form
        class="gap-md border-base-300 pt-md flex flex-col border-t"
        onsubmit={(event) => {
          event.preventDefault();
          add(() => commands.addTestContestant({ entityType, level }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.single.title')}</h3>
        <RadioGroup
          legend={t('adminApp.tryApps.single.kind')}
          name="entityType"
          options={SERVED_ENTITY_TYPES.map((value) => ({ value, label: t(`adminApp.tryApps.single.kinds.${value}`) }))}
          bind:selected={() => entityType, (value) => (entityType = value ?? 'candidate')}
          radioProps={(value) => ({ 'data-testid': `admin-try-kind-${value}` })} />
        <RadioGroup
          legend={t('adminApp.tryApps.single.level')}
          name="level"
          options={TEST_LEVELS.map((value) => ({ value, label: t(`adminApp.tryApps.single.levels.${value}`) }))}
          bind:selected={() => level, (value) => (level = value ?? 'info')}
          radioProps={(value) => ({ 'data-testid': `admin-try-level-${value}` })} />
        <Button
          type="submit"
          variant="main"
          class="w-auto self-start"
          loading={pending}
          disabled={previewsWithheld}
          text={t('adminApp.tryApps.single.submit')}
          data-testid="admin-try-add-one" />
      </form>
    </section>
  </div>

  <section class="gap-md flex flex-col" aria-labelledby="admin-try-links" data-testid="admin-try-links">
    <h2 id="admin-try-links" tabindex="-1" class="text-lg font-bold">{t('adminApp.tryApps.links.title')}</h2>
    <p>{t('adminApp.tryApps.links.text')}</p>
    <form
      class="gap-md flex flex-col"
      onsubmit={(event) => {
        event.preventDefault();
        makeLink();
      }}>
      <!-- bind: keep — linkName is a $state the form sends and empties -->
      <Input
        type="text"
        commitOn="input"
        required
        label={t('adminApp.tryApps.links.name')}
        maxlength={MAX_PREVIEW_LINK_NAME}
        bind:value={linkName}
        data-testid="admin-try-link-name" />
      <RadioGroup
        legend={t('adminApp.tryApps.links.days')}
        name="days"
        options={PREVIEW_LINK_DAYS.map((value) => ({
          value: String(value),
          label: t(`adminApp.tryApps.links.daysOptions.${value}`)
        }))}
        bind:selected={
          () => String(linkDays), (value) => (linkDays = PREVIEW_LINK_DAYS.find((days) => String(days) === value) ?? 7)
        }
        radioProps={(value) => ({ 'data-testid': `admin-try-link-days-${value}` })} />
      <Button
        type="submit"
        variant="main"
        class="w-auto self-start"
        loading={pending}
        disabled={previewsWithheld || linkName.trim() === ''}
        text={t('adminApp.tryApps.links.submit')}
        data-testid="admin-try-link-make" />
    </form>
    {#if madeLink !== undefined}
      <div class="bg-base-200 gap-md px-lg py-lg flex flex-col rounded-lg" data-testid="admin-try-link-made">
        <p>{t('adminApp.tryApps.links.created')}</p>
        <Input
          type="text"
          label={t('adminApp.tryApps.links.address')}
          value={madeLink}
          readonly
          data-testid="admin-try-link-address" />
        <Button
          type="button"
          class="w-auto self-start"
          icon="copy"
          text={t('adminApp.tryApps.links.copy')}
          onclick={copyLink}
          data-testid="admin-try-link-copy" />
      </div>
    {/if}
    {#if !data.links?.length}
      <p class="small-info">{t('adminApp.tryApps.links.listEmpty')}</p>
    {:else}
      <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
      <ul class="divide-base-300 m-0 flex list-none flex-col divide-y p-0" role="list">
        {#each data.links as { id, name, opened, expiresAt } (id)}
          <li class="gap-md py-sm flex flex-wrap items-center justify-between" data-testid="admin-try-link">
            <span>
              <span class="font-bold">{name}</span>
              <span class="small-info block"
                >{t('adminApp.tryApps.links.info', { opened, until: formatDateTime(expiresAt, admin.locale) })}</span>
            </span>
            <Button
              type="button"
              class="w-auto"
              color="warning"
              text={t('adminApp.tryApps.links.withdraw')}
              aria-label={t('adminApp.tryApps.links.withdrawLabel', { name })}
              onclick={() => withdrawLink(id)}
              data-testid="admin-try-link-withdraw" />
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="gap-md flex flex-col" aria-labelledby="admin-try-list" data-testid="admin-try-list">
    <h2 id="admin-try-list" tabindex="-1" class="text-lg font-bold">{t('adminApp.tryApps.list.title')}</h2>
    {#if tests.length === 0}
      <p class="small-info">{t('adminApp.tryApps.list.empty')}</p>
    {:else}
      <!-- `role="list"` keeps the list's semantics in WebKit, which drops them from a list styled `list-none` -->
      <ul class="divide-base-300 m-0 flex list-none flex-col divide-y p-0" role="list">
        {#each tests as { id, name, type } (id)}
          <li class="gap-md py-sm flex flex-wrap items-center justify-between" data-testid="admin-try-test">
            <span>
              <a class="link" href={getRoute.current({ route: 'AdminAppContestant', entityType: type, entityId: id })}
                >{name}</a>
              <span class="small-info">{t(`adminApp.tryApps.list.${type}`)}</span>
            </span>
            {#if data.contestantAppOrigin !== null}
              <!-- Another document: the Contestant App may be on the project's own host. -->
              <Button
                class="w-auto"
                href="{data.contestantAppOrigin}{getRoute.current({
                  route: 'ContestantAppEntityHome',
                  entityType: type,
                  entityId: id
                })}"
                data-sveltekit-reload
                text={t('adminApp.tryApps.list.open')}
                icon="next"
                iconPos="end"
                data-testid="admin-try-open-contestant" />
            {/if}
          </li>
        {/each}
      </ul>
      <Button
        type="button"
        class="w-auto self-start"
        color="warning"
        icon="trash"
        text={t('adminApp.tryApps.remove.button')}
        onclick={() => !pending && removeDialog?.openModal()}
        data-testid="admin-try-remove" />
    {/if}
  </section>
</AdminPage>

<!-- bind: keep — removeDialog is a $state single ref; read in the button's handler -->
<ConfirmDialog
  bind:this={removeDialog}
  destructive
  title={t('adminApp.tryApps.remove.title')}
  confirmLabel={t('adminApp.tryApps.remove.confirm')}
  onConfirm={removeAll}
  onClose={() => {
    if (!tests.length) document.getElementById('admin-try-list')?.focus();
  }}
  confirmTestId="admin-try-remove-confirm">
  <p>{t('adminApp.tryApps.remove.text')}</p>
</ConfirmDialog>
