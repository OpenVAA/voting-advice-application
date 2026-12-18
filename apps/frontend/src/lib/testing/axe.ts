import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * The WCAG 2.1 A and AA rules of axe-core that a component test checks.
 */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Run axe-core's WCAG 2.1 A and AA rules on a mounted element in a jsdom component test and expect no violation.
 *
 * `color-contrast` is disabled: jsdom has no layout and no canvas, so axe cannot compute the colours a user sees and reports the rule incomplete. The route-level scans in the E2E suite own colour contrast.
 *
 * A violation fails the expectation with the rule's id and the number of nodes it found, which names what to fix.
 *
 * @param element - The element whose subtree is checked, usually a component's mount target.
 */
export async function expectNoAxeViolations(element: Element): Promise<void> {
  const results = await axe.run(element, {
    runOnly: { type: 'tag', values: WCAG_TAGS },
    rules: { 'color-contrast': { enabled: false } }
  });
  expect(results.violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
}
