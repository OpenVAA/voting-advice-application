/**
 * The drawer of the mounted app, opened by handing it a payload.
 *
 * `DrawerHost.svelte` owns the `<dialog>`. Each app that offers drawers sets `drawers` on the `Layout` in its own root layout, below that app's context init, and `Layout` mounts one host before the page and one after it. What is open belongs to one of them, by its `side`. On a wide screen it stands in a column of its own beside the page, and otherwise over the page. Any component inside that app opens it with `drawerHost.open(payload)` and closes it with `drawerHost.close(key)`. Because the host sits below the app's contexts, the payload's component resolves every context it reads (e.g. the voter and filter contexts `EntityDetails` needs) without the opener capturing or re-providing any of them.
 *
 * A payload takes the place of what is open, or with `over` opens on top of it. The lower one then stays mounted, with its scroll position, and is there again when the upper one closes.
 *
 * Enabling drawers in another app (e.g. the Admin App) is the `drawers` property of the `<Layout>` in that app's root layout. One module-level state serves every app because only one app's layout is mounted at a time; `register` reports a second concurrent host at the same side, and `open` reports a call made where no host is mounted instead of doing nothing silently.
 *
 * Client-only by construction: `open` is only ever called from `$effect`s / event handlers, so this module-level singleton is never written during SSR (where it would leak across requests). The `browser` guard in `open` below turns that from a call-site convention into an enforced invariant.
 */

import { log } from '@openvaa/app-shared';
import { browser } from '$app/env';
import type { Component } from 'svelte';

/** A side of the page, in reading order. */
export type DrawerSide = 'start' | 'end';

/** How much of the screen a payload takes up. */
export interface DrawerShape {
  /** `'full'` is nearly as tall as the screen. `'content'` is as tall as the content, up to about half of the screen, and leaves the page behind unshaded. @default 'full' */
  size?: 'full' | 'content';
  /** How far down the user has dragged the panel, in pixels. @default 0 */
  offset?: number;
}

export interface DrawerPayload<TProps extends object = Record<string, unknown>> {
  /** Identifies the opener; `close(key)` only closes the drawer if it still shows this payload. */
  key: string;
  /** Accessible name of the dialog. A getter, so it can track reactive state of the opener. */
  title: () => string;
  /** The drawer's content. Rendered by the host, inside the app whose layout mounts it, so it resolves that app's contexts itself. */
  component: Component<TProps>;
  /** The component's props. A getter the host re-reads while rendering, so reactive state it reads (a latched entity, say) updates the open drawer in place without reopening it. */
  props: () => TProps;
  /** Called when the USER dismisses the drawer (close button, backdrop, Escape, or by opening another payload in its place). Routed openers navigate here. */
  onDismiss?: () => void;
  /** The `data-testid` carried onto the host's dialog, or onto the upper panel of a payload opened over another. */
  testId?: string;
  /** Whether to open on top of the payload that is open, when there is one, rather than in its place. A payload that names another `side` than that of the open one takes its place all the same. @default false */
  over?: boolean;
  /** The side of the page the payload is at when there is room for it beside the page. One opened over another is at the side of that one. @default 'end' */
  side?: DrawerSide;
  /** Whether the content has a header of its own that sticks to its top. A column then puts only the close button over the end of it, and the content leaves 3 rem free there. @default false */
  hasHeader?: boolean;
  /** The panel's shape when it is over the page. A getter, so the content can change it while it is open. */
  shape?: () => DrawerShape;
}

/** The erased form of a payload the host stores and renders. Only `open` produces it. */
export type HostedDrawerPayload = DrawerPayload<Record<string, unknown>>;

let nextKey = 0;

class DrawerHostState {
  /** The open payloads, the one on top last. */
  levels = $state.raw<ReadonlyArray<HostedDrawerPayload>>([]);

  /** `levels` outside reactive state: an opener closes the drawer from its effect's teardown, where Svelte reads `$state` as it was before the change that ran the teardown. */
  #open: ReadonlyArray<HostedDrawerPayload> = [];

  /** The payload on top. */
  get current(): HostedDrawerPayload | null {
    return this.levels.at(-1) ?? null;
  }

  /** The side of the open payloads. */
  get side(): DrawerSide {
    return this.levels[0]?.side ?? 'end';
  }

  /** Whether there is room for the open payloads in a column beside the page. Written by `Layout`, and `false` on the server. */
  hasRoom = $state(false);

  /** The side of the page the open payloads have a column at, or `undefined` when nothing is open or it is over the page. */
  get columnSide(): DrawerSide | undefined {
    return this.hasRoom && this.levels.length ? this.side : undefined;
  }

  /** The side the page has made room for the column at. Written by `Layout`, which follows `columnSide` once it has measured the page. */
  placedSide = $state<DrawerSide>();

  /** Whether the last close skips the close animation. Read by the host as it closes; `open` resets it. */
  instant = false;

  /** The number of mounted `DrawerHost`s at each side. Exactly one while an app with drawers is mounted, zero otherwise. */
  #hosts: Record<DrawerSide, number> = { start: 0, end: 0 };

  newKey = (prefix: string): string => `${prefix}-${++nextKey}`;

  open = <TProps extends object>(payload: DrawerPayload<TProps>): void => {
    // The doc-comment above states the client-only invariant; this guard ENFORCES it, so a future server-side caller cannot leak one request's payload into another request that shares this module scope.
    if (!browser) return;
    if (this.#hosts[payload.side ?? 'end'] === 0)
      log.warn(
        `drawerHost.open('${payload.key}') was called, but no <DrawerHost /> is mounted: set \`drawers\` on the <Layout> of this app.`
      );
    this.instant = false;
    // Sound: this signature has already checked that `props` returns what `component` accepts, and `Component` is contravariant in its props, so no cast-free widening exists.
    const hosted = payload as unknown as HostedDrawerPayload;
    const index = this.#open.findIndex(({ key }) => key === payload.key);
    const isSameSide = !payload.side || payload.side === (this.#open[0]?.side ?? 'end');
    const lower = payload.over && isSameSide ? this.#open.slice(0, index < 0 ? undefined : index) : [];
    const replaced = this.#open.slice(lower.length).filter(({ key }) => key !== payload.key);
    this.#setLevels([...lower, hosted]);
    replaced.forEach(({ onDismiss }) => onDismiss?.());
  };

  /**
   * Close the drawer.
   * @param key - The payload to close, with those on top of it. Nothing happens when it is not open; without it every payload is closed.
   * @param options.instant - Whether the dialog closes at once, without its animation, e.g. before a navigation that moves focus to the new page. @default false
   */
  close = (key?: string, { instant = false }: { instant?: boolean } = {}): void => {
    const index = key ? this.#open.findIndex((payload) => payload.key === key) : 0;
    if (!this.#open.length || index < 0) return;
    this.instant = instant;
    this.#setLevels(this.#open.slice(0, index));
  };

  #setLevels(levels: Array<HostedDrawerPayload>): void {
    this.#open = levels;
    this.levels = levels;
  }

  /**
   * Called by `DrawerHost` at component init — before any opener's `$effect` can call `open` — and returns the unregister function for its teardown.
   *
   * A second concurrent host at a side is reported rather than thrown on: two hosts would both show every payload, but an app's layout can briefly outlive a navigation into another app while its outro runs, and a throw there would break that navigation.
   */
  register = (side: DrawerSide = 'end'): (() => void) => {
    if (this.#hosts[side] > 0)
      log.warn('A second <DrawerHost /> was mounted at the same side: only the <Layout> of an app mounts them.');
    this.#hosts[side]++;
    return () => {
      this.#hosts[side]--;
      if (!this.#hosts.start && !this.#hosts.end) this.#setLevels([]);
    };
  };
}

export const drawerHost = new DrawerHostState();
