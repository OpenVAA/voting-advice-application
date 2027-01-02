import { log } from '@openvaa/app-shared';
import { getLocale } from '#lib/paraglide/runtime.js';
import { constants } from '#lib/utils/constants.ts';
import { prefersReducedMotion } from '#lib/utils/motion.ts';
import { DELAY } from '#lib/utils/timing.ts';

/**
 * # The bot check
 *
 * A deployment that sets `PUBLIC_BOT_CHECK_SITE_KEY` asks a visitor's browser for a Cloudflare Turnstile token before a password sign-in and before a request for a mailed link, and the backend verifies the token. With the variable unset nothing here loads anything and every function answers nothing.
 *
 * A page that asks for a token renders the `BotCheck` component above the button that makes the request. Each request draws a widget of its own in the component's region and removes it when it ends. The region takes no room unless the provider wants the visitor to act.
 */

/** The provider's origin, which the content security policy names while the check is on. */
export const BOT_CHECK_ORIGIN = 'https://challenges.cloudflare.com';

/** The name of the form field a password sign-in posts its token in. */
export const BOT_CHECK_FIELD = 'botCheckToken';

/** The id of the region the widgets are drawn in. */
export const BOT_CHECK_REGION_ID = 'bot-check';

/** How long a token is waited for, which covers a visitor solving a challenge. */
const TOKEN_TIMEOUT_MS = 120_000;

/** How long the provider's script is waited for. */
const SCRIPT_TIMEOUT_MS = 10_000;

/** The narrowest region, in pixels, that holds the provider's widget of normal size. */
const NORMAL_WIDGET_WIDTH = 300;

/** The part of the provider's script API this module calls. */
type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  execute: (container: HTMLElement) => void;
  remove: (widgetId: string) => void;
};

/** The place on the page the widgets are drawn in. */
export type BotCheckRegion = {
  /** The element each widget is added to. */
  container: HTMLElement;
  /** Shows the region and moves focus to it. */
  open: () => void;
  /** Starts to hide the region and gives focus back. */
  close: () => void;
};

/**
 * The site key of the deployment's bot check, or nothing while the check is off.
 */
export function botCheckSiteKey(): string | undefined {
  return constants.PUBLIC_BOT_CHECK_SITE_KEY || undefined;
}

let script: Promise<Turnstile> | undefined;
let region: BotCheckRegion | undefined;
let giveUp: (() => void) | undefined;

/**
 * Make a region the place the widgets are drawn in.
 * @param added - The region, whose container is on the page.
 * @returns Withdraws the region and gives up a token awaited in it.
 */
export function registerBotCheckRegion(added: BotCheckRegion): () => void {
  region = added;
  return () => {
    // The next page's region may be registered before this one is withdrawn.
    if (region !== added) return;
    region = undefined;
    giveUp?.();
  };
}

/**
 * Ask the visitor's browser for a token of the bot check. A token is good for one request, so every request takes its own.
 *
 * @returns The token; nothing while the check is off, outside a browser, or when the provider gave no token, in which case the backend refuses the request.
 */
export async function takeBotCheckToken(): Promise<string | undefined> {
  const siteKey = botCheckSiteKey();
  if (!siteKey || typeof document === 'undefined') return undefined;
  try {
    const turnstile = await loadScript();
    // A token still awaited belongs to a request that was given up.
    giveUp?.();
    if (!region) {
      log.error('The bot check has no region on this page');
      return undefined;
    }
    return await runWidget(turnstile, siteKey, region);
  } catch {
    return undefined;
  }
}

/** Draws a widget in an element of its own in the region, answers its token, and removes both once the region has slid shut. */
async function runWidget(
  turnstile: Turnstile,
  siteKey: string,
  { container, open, close }: BotCheckRegion
): Promise<string | undefined> {
  const mount = document.createElement('div');
  container.append(mount);
  let id: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  function remove(): void {
    if (id !== undefined) turnstile.remove(id);
    mount.remove();
  }
  try {
    return await new Promise<string | undefined>((resolve) => {
      stop = giveUp = () => resolve(undefined);
      timer = setTimeout(stop, TOKEN_TIMEOUT_MS);
      id = turnstile.render(mount, {
        sitekey: siteKey,
        language: getLocale(),
        size: container.clientWidth < NORMAL_WIDGET_WIDTH ? 'compact' : 'normal',
        execution: 'execute',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': stop,
        'timeout-callback': stop,
        'before-interactive-callback': open
      });
      turnstile.execute(mount);
    });
  } finally {
    clearTimeout(timer);
    // A newer request has taken the region over, and closes it itself.
    if (giveUp !== stop) remove();
    else {
      giveUp = undefined;
      close();
      if (prefersReducedMotion()) remove();
      else setTimeout(remove, DELAY.sm);
    }
  }
}

function loadScript(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const element = document.createElement('script');
    element.src = `${BOT_CHECK_ORIGIN}/turnstile/v0/api.js?render=explicit`;
    element.async = true;
    function fail(): void {
      script = undefined;
      element.remove();
      reject(new Error('The bot check script did not load'));
    }
    const timer = setTimeout(fail, SCRIPT_TIMEOUT_MS);
    element.onload = () => {
      clearTimeout(timer);
      const turnstile = (window as { turnstile?: Turnstile }).turnstile;
      if (turnstile) resolve(turnstile);
      else reject(new Error('The bot check script defined no API'));
    };
    element.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.head.append(element);
  });
  return script;
}
