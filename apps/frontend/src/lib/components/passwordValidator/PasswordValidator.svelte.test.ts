/**
 * `PasswordValidator.svelte` — the progress value the animated bar tracks.
 *
 * The ratio of passed rules is a pure function of `validationRules`, so it is a `$derived`; pushing it into the `Tween` is a side effect and is not. Folding the push into the `$derived` would drop the push silently: the bar would sit at 0 for every password while the rule list above it updated correctly, and neither the compiler nor the type checker would notice.
 *
 * This test locks the observable contract on both sides: the ratio the component computes, and the fact that the ratio is PUSHED into the tween on every recomputation. Do not adapt its cases to whatever an implementation happens to do.
 *
 * `Tween` is replaced by a recording class rather than driven through real time. The claim under test is about the target values the component pushes, not about the easing curve `svelte/motion` applies between them; asserting on an animated intermediate would make the test a clock test.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Hoisted so the `svelte/motion` factory below can close over it. `vi.mock` factories are lifted above the module body, so a plain top-level `const` would be in its temporal dead zone at factory-definition time.
 */
const { progressTargets } = vi.hoisted(() => ({ progressTargets: [] as Array<number> }));

/**
 * A minimal class with the surface `PasswordValidator` uses from `Tween`: `current` (read by the markup) and the `target` and `set` pushes under test, which jump to their value. Every target is recorded in order, which is the whole observation this file makes.
 */
vi.mock('svelte/motion', () => ({
  Tween: class {
    current: number;
    constructor(initial: number) {
      this.current = initial;
    }
    get target(): number {
      return this.current;
    }
    set target(next: number) {
      void this.set(next);
    }
    set(next: number): Promise<void> {
      progressTargets.push(next);
      this.current = next;
      return Promise.resolve();
    }
  }
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const PasswordValidator = (await import('./PasswordValidator.svelte')).default;

/** The five positive (non-negative) rules `passwordValidation.ts` declares: length, uppercase, lowercase, number, symbol. `validationRules` is exactly this set, and it is the denominator of the ratio. */
const POSITIVE_RULE_COUNT = 5;

/** The component validates on a 200 ms debounce, so nothing recomputes until this much fake time has passed. */
const DEBOUNCE_MS = 200;

let teardown: Array<() => void> = [];

beforeEach(() => {
  progressTargets.length = 0;
  // Only the timer functions the debounce uses are faked. Leaving the microtask queue and `requestAnimationFrame` real keeps `flushSync()` behaving as it does in production.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  for (const stop of teardown.reverse()) stop();
  teardown = [];
  vi.useRealTimers();
});

/**
 * Mount the component against a reactive props object so a test can change the password AFTER mount and observe the recomputation, which is the only way to assert "on every recomputation" rather than "once at mount".
 */
function render(
  password: string,
  username = '',
  id?: string
): { props: { password: string; username: string }; target: HTMLElement } {
  const props = $state({ password, username, ...(id ? { id } : {}) });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(PasswordValidator, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { props, target };
}

/** The text of an element as it is shown, without its visually hidden parts. */
function visibleText(element: Element | null | undefined): string | undefined {
  if (!element) return undefined;
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('.sr-only')) hidden.remove();
  return copy.textContent?.replace(/\s+/g, ' ').trim();
}

/** Advance past the debounce and settle the reactive graph, so the pushed target reflects the new password. */
function settle(): void {
  vi.advanceTimersByTime(DEBOUNCE_MS);
  flushSync();
}

describe('PasswordValidator progress', () => {
  it('pushes 0 when no positive rule is satisfied', () => {
    render('');
    settle();

    expect(progressTargets.at(-1)).toBe(0);
  });

  it('pushes 1 when every positive rule is satisfied', () => {
    render('Abcdef1!');
    settle();

    expect(progressTargets.at(-1)).toBe(1);
  });

  it('pushes the completed-rule ratio for a partially satisfied password', () => {
    // `Abcdefgh` satisfies length, uppercase and lowercase; it has no digit and no symbol.
    render('Abcdefgh');
    settle();

    expect(progressTargets.at(-1)).toBeCloseTo(3 / POSITIVE_RULE_COUNT);
  });

  it('pushes the strength of a valid password that lacks character classes', () => {
    // `abcdefgh` is long enough and so valid, but it meets only the length and lowercase rules.
    render('abcdefgh');
    settle();

    expect(progressTargets.at(-1)).toBeCloseTo(2 / POSITIVE_RULE_COUNT);
  });

  it('pushes a fresh target into the tween on every recomputation', () => {
    const { props } = render('');
    settle();
    expect(progressTargets.at(-1)).toBe(0);

    const pushesBefore = progressTargets.length;
    props.password = 'Abcdefgh';
    flushSync();
    settle();

    // A conversion that dropped the push would leave the count unmoved here while the rule list above the bar updated — the exact silent failure this file exists to catch.
    expect(progressTargets.length).toBeGreaterThan(pushesBefore);
    expect(progressTargets.at(-1)).toBeCloseTo(3 / POSITIVE_RULE_COUNT);
  });
});

describe('PasswordValidator rule list', () => {
  it('lists the rules that are not enforced under the stronger-with label, and the enforced ones above it', () => {
    render('');
    settle();

    const strength = document.querySelector('[data-testid="password-validator-strength-rules"]');
    expect(strength?.parentElement?.firstChild?.textContent?.trim()).toBe(
      'contestantApp.register.passwordValidation.strongerWith'
    );
    expect(Array.from(strength?.querySelectorAll('li') ?? [], (li) => visibleText(li))).toEqual([
      'contestantApp.register.passwordValidation.uppercase',
      'contestantApp.register.passwordValidation.lowercase',
      'contestantApp.register.passwordValidation.number',
      'contestantApp.register.passwordValidation.symbol'
    ]);
    const topLevel = strength?.parentElement?.parentElement;
    expect(visibleText(topLevel?.firstElementChild)).toBe('contestantApp.register.passwordValidation.length');
  });
});

describe('PasswordValidator accessibility', () => {
  /** The rule list's item that states the length rule. */
  function lengthRule(target: HTMLElement): Element | undefined {
    return Array.from(target.querySelectorAll('li')).find(
      (li) => visibleText(li) === 'contestantApp.register.passwordValidation.length'
    );
  }

  it('says before an unmet rule that it is not met, and shows no check', () => {
    const { target } = render('');
    settle();

    const rule = lengthRule(target);
    expect(rule?.querySelector('.sr-only')?.textContent).toBe('components.passwordValidator.notMet');
    expect(rule?.querySelector('svg')).toBeNull();
  });

  it('says before a met rule that it is met, and shows a check hidden from assistive technology', () => {
    const { target } = render('abcdefgh');
    settle();

    const rule = lengthRule(target);
    expect(rule?.querySelector('.sr-only')?.textContent).toBe('components.passwordValidator.met');
    expect(rule?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('hides the ✘ of a violated rule from assistive technology and says the rule is not met', () => {
    // A password containing the username violates the enforced negative rule.
    const { target } = render('Abcdef1!maija', 'maija');
    settle();

    const violated = target.querySelector('li.text-error');
    expect(violated, 'a violated rule should be listed').not.toBeNull();
    expect(violated?.querySelector('[aria-hidden="true"]')?.textContent).toBe('✘');
    expect(violated?.querySelector('.sr-only')?.textContent).toBe('components.passwordValidator.notMet');
  });

  it('names the strength bar', () => {
    const { target } = render('');
    settle();

    expect(target.querySelector('progress')?.getAttribute('aria-label')).toBe('components.passwordValidator.strength');
  });

  it('gives the rule list the id it is passed, and a unique one otherwise', () => {
    const { target: given } = render('', '', 'the-rules');
    const { target: first } = render('');
    const { target: second } = render('');
    settle();

    expect(given.querySelector('ul')?.id).toBe('the-rules');
    const firstId = first.querySelector('ul')?.id;
    expect(firstId).toBeTruthy();
    expect(firstId).not.toBe(second.querySelector('ul')?.id);
  });
});
