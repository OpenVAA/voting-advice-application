import { log } from '@openvaa/app-shared';
import { constants } from '#lib/utils/constants.ts';
import { prefersReducedMotion } from '#lib/utils/motion.ts';
import { DELAY } from '#lib/utils/timing.ts';

/**
 * # The bot check
 *
 * A deployment that sets `PUBLIC_CAPTCHA_SITE_ID` asks a visitor's browser for a Cloudflare Turnstile token before a password sign-in and before a request for a mailed link, and the backend verifies the token. With the variable unset nothing here loads anything and every function answers nothing.
 *
 * A page that asks for a token holds a slot, an element with `{@attach botCheckSlot}`, above the button that makes the request. Each request draws a widget of its own there and removes it when it ends. The widget takes no room unless the provider wants the visitor to act: the slot then opens, and the widget's region takes focus so that a keyboard or screen reader user reaches it.
 */

/** The provider's origin, which the content security policy names while the check is on. */
export const BOT_CHECK_ORIGIN = 'https://challenges.cloudflare.com';

/** The name of the form field a password sign-in posts its token in. */
export const BOT_CHECK_FIELD = 'botCheckToken';

/** The id of the region a widget is drawn in. */
export const BOT_CHECK_REGION_ID = 'bot-check';

/** How long a token is waited for, which covers a visitor solving a challenge. */
const TOKEN_TIMEOUT_MS = 120_000;

/** How long the provider's script is waited for. */
const SCRIPT_TIMEOUT_MS = 10_000;

/** The part of the provider's script API this module calls. */
type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  execute: (container: HTMLElement) => void;
  remove: (widgetId: string) => void;
};

/**
 * The site key of the deployment's bot check, or nothing while the check is off.
 */
export function botCheckSiteKey(): string | undefined {
  return constants.PUBLIC_CAPTCHA_SITE_ID || undefined;
}

let script: Promise<Turnstile> | undefined;
let slot: HTMLElement | undefined;
let giveUp: (() => void) | undefined;

/**
 * An attachment that makes an element the place the widget is drawn in while the element is on the page.
 */
export function botCheckSlot(element: HTMLElement): () => void {
  slot = element;
  return () => {
    // The next page's slot may be attached before this one is detached.
    if (slot !== element) return;
    slot = undefined;
    giveUp?.();
  };
}

/**
 * Ask the visitor's browser for a token of the bot check. A token is good for one request, so every request takes its own.
 *
 * @param label - The accessible name of the region the widget is drawn in, in the page's language.
 * @returns The token; nothing while the check is off, outside a browser, or when the provider gave no token, in which case the backend refuses the request.
 */
export async function takeBotCheckToken(label: string): Promise<string | undefined> {
  const siteKey = botCheckSiteKey();
  if (!siteKey || typeof document === 'undefined') return undefined;
  try {
    const turnstile = await loadScript();
    // A token still awaited belongs to a request that was given up.
    giveUp?.();
    if (!slot) {
      log.error('The bot check has no slot on this page');
      return undefined;
    }
    return await runWidget(turnstile, siteKey, drawRegion(slot, label));
  } catch {
    return undefined;
  }
}

/**
 * Run `use` with a token of the bot check: at once and with no token while the check is off, so that a caller behaves exactly as it does without the check, and otherwise once the token is taken.
 *
 * @param label - Gives the accessible name of the widget's region; called only while the check is on.
 * @param use - What to do with the token.
 */
export function withBotCheckToken<TResult>(
  label: () => string,
  use: (token: string | undefined) => TResult
): TResult | Promise<Awaited<TResult>> {
  if (!botCheckSiteKey()) return use(undefined);
  return takeBotCheckToken(label()).then(use) as Promise<Awaited<TResult>>;
}

type Region = { container: HTMLElement; open: () => void; close: (removeWidget: () => void) => void };

async function runWidget(turnstile: Turnstile, siteKey: string, region: Region): Promise<string | undefined> {
  let id: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  try {
    return await new Promise<string | undefined>((resolve) => {
      stop = giveUp = () => resolve(undefined);
      timer = setTimeout(stop, TOKEN_TIMEOUT_MS);
      id = turnstile.render(region.container, {
        sitekey: siteKey,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': stop,
        'timeout-callback': stop,
        'before-interactive-callback': region.open
      });
      turnstile.execute(region.container);
    });
  } finally {
    clearTimeout(timer);
    if (giveUp === stop) giveUp = undefined;
    region.close(() => {
      if (id !== undefined) turnstile.remove(id);
    });
  }
}

/** Adds a closed region to the slot. Opening slides it open and focuses it; closing slides it shut, then removes the widget and the region. */
function drawRegion(parent: HTMLElement, label: string): Region {
  const frame = document.createElement('div');
  frame.className =
    'grid w-full grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] ease-out motion-reduce:transition-none';
  frame.style.transitionDuration = `${DELAY.sm}ms`;
  const clip = document.createElement('div');
  clip.className = 'min-h-0 overflow-hidden';
  const container = document.createElement('div');
  container.id = BOT_CHECK_REGION_ID;
  container.className = 'flex justify-center pb-md';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', label);
  container.tabIndex = -1;
  clip.append(container);
  frame.append(clip);
  parent.append(frame);

  function setOpen(open: boolean): void {
    frame.classList.toggle('grid-rows-[0fr]', !open);
    frame.classList.toggle('grid-rows-[1fr]', open);
    frame.classList.toggle('opacity-0', !open);
  }

  return {
    container,
    open: () => {
      setOpen(true);
      container.focus();
    },
    close: (removeWidget) => {
      // The next request's region may be drawn while this one slides shut.
      container.removeAttribute('id');
      setOpen(false);
      function remove(): void {
        removeWidget();
        frame.remove();
      }
      if (prefersReducedMotion()) remove();
      else setTimeout(remove, DELAY.sm);
    }
  };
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
