<!--@component
# Try the Apps Page

The way into the Voter App and the Contestant App before they are open, with the project's test candidates and parties: many added at once for the Voter App, one at a time for the Contestant App, each opened there as itself, and all removed together.
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import {
    MAX_TEST_CONTESTANTS,
    MAX_TEST_LIST_SIZE,
    MAX_TEST_PARTIES,
    TEST_KINDS,
    TEST_LEVELS
  } from '#lib/admin/testContestants/testContestants.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { TestKind, TestLevel } from '#lib/admin/testContestants/testContestants.ts';
  import type { CommandResult } from '#lib/commands/command.type.ts';

  const { data } = $props();

  const { t, getRoute } = getAppContext();
  // `commands` is a stable reference; `locale` is a reactive accessor and is read as `admin.locale`.
  const admin = getAdminContext();
  const { commands } = admin;

  let parties = $state(3);
  let listSize = $state(2);
  let kind = $state<TestKind>('candidate');
  let level = $state<TestLevel>('info');
  let pending = $state(false);
  let status = $state<{ text: string; tone: StatusBannerTone } | undefined>();
  let removeDialog = $state<ConfirmDialog | undefined>();

  const tests = $derived([
    ...(data.tests?.organizations ?? [])
      .map(({ id, name }) => ({ id, name: translate(name, admin.locale), type: 'organization' as const }))
      .sort((a, b) => a.name.localeCompare(b.name, admin.locale)),
    ...(data.tests?.candidates ?? []).map(({ id, firstName, lastName }) => ({
      id,
      name: `${firstName} ${lastName}`,
      type: 'candidate' as const
    }))
  ]);

  /** The message of a reply that added or removed nothing. */
  function refusalOf(result: CommandResult): string {
    const reason = result.type === 'failure' ? result.data.type : undefined;
    if (reason === 'test-limit') return t('adminApp.tryApps.outcome.testLimit', { max: MAX_TEST_CONTESTANTS });
    if (reason === 'no-contests') return t('adminApp.tryApps.outcome.noContests');
    return t('adminApp.tryApps.outcome.failed');
  }

  async function add(call: () => Promise<CommandResult>): Promise<void> {
    if (pending) return;
    pending = true;
    const result = await call();
    if (result.type === 'success') {
      const { organizations, candidates } = result.data as { organizations: number; candidates: number };
      status = { text: t('adminApp.tryApps.outcome.added', { organizations, candidates }), tone: 'success' };
      await refreshAll();
    } else {
      status = { text: refusalOf(result), tone: 'error' };
    }
    pending = false;
  }

  async function removeAll(): Promise<string | undefined> {
    const result = await commands.removeTestContestants({});
    if (result.type !== 'success') return refusalOf(result);
    status = {
      text: t('adminApp.tryApps.outcome.removed', { count: (result.data as { removed: number }).removed }),
      tone: 'success'
    };
    await refreshAll();
    return undefined;
  }
</script>

<AdminPage title={t('adminApp.tryApps.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.tryApps.ingress')}</p>
  {/snippet}

  <StatusBanner
    mode="live"
    tone={status?.tone ?? 'success'}
    message={status?.text ?? ''}
    dismissKey={status}
    data-testid="admin-try-status" />

  <div class="wide gap-md mx-auto flex w-full max-w-[64rem] flex-wrap items-start justify-center">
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
          add(() => commands.addTestContestants({ parties, listSize }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.many.title')}</h3>
        <p>{t('adminApp.tryApps.many.text')}</p>
        <Input
          type="number"
          label={t('adminApp.tryApps.many.parties')}
          min={0}
          max={MAX_TEST_PARTIES}
          value={parties}
          onChange={(value) => (parties = typeof value === 'number' ? value : 0)}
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
          add(() => commands.addTestContestant({ kind, level }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.single.title')}</h3>
        <RadioGroup
          legend={t('adminApp.tryApps.single.kind')}
          name="kind"
          options={TEST_KINDS.map((value) => ({ value, label: t(`adminApp.tryApps.single.kinds.${value}`) }))}
          bind:selected={() => kind, (value) => (kind = value ?? 'candidate')}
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
          text={t('adminApp.tryApps.single.submit')}
          data-testid="admin-try-add-one" />
      </form>
    </section>
  </div>

  <section class="gap-md flex flex-col" aria-labelledby="admin-try-list" data-testid="admin-try-list">
    <h2 id="admin-try-list" class="text-lg font-bold">{t('adminApp.tryApps.list.title')}</h2>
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
              <span class="text-secondary text-sm">{t(`adminApp.tryApps.list.${type}`)}</span>
            </span>
            {#if data.appOrigin !== null}
              <!-- Another document: the Contestant App may be on the project's own host. -->
              <Button
                class="w-auto"
                href="{data.appOrigin}{getRoute.current({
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
        onclick={() => removeDialog?.openModal()}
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
  confirmTestId="admin-try-remove-confirm">
  <p>{t('adminApp.tryApps.remove.text')}</p>
</ConfirmDialog>
