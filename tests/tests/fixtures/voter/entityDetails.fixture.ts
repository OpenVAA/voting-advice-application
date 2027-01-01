/**
 * @file entityDetails fixture.
 *
 * Function-fixture for the entity-details (drawer / page) view. Tab-name SETTINGS keywords map to i18n display labels internally; spec bodies use the SETTINGS keyword for readability. Info-item assertions accept regex/substring matchers to accommodate the `[<id-token>]` prefix on display strings.
 *
 * **Rigidity contract** (identical to siblings):
 * - NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO
 *   `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';

/**
 * Mapping from SETTINGS keyword to i18n-displayed tab label. The SETTINGS keyword `children` displays as "Members"; `info` as "Basic Info"; `opinions` as "Opinions". Spec bodies stay free of i18n details by passing the SETTINGS keyword.
 *
 * NOTE: regex anchored case-insensitive; not exact-equality. Locked against apps/frontend/src/lib/i18n/messages/en/entityDetails.json.
 */
export const TAB_LABELS = Object.freeze({
  info: /Basic Info/i,
  children: /Members/i,
  opinions: /Opinions/i
}) as Readonly<Record<'info' | 'children' | 'opinions', RegExp>>;

/**
 * Mapping from SETTINGS keyword to the per-tab container testid (used to scope `getInfoItems` / `getQuestionDisplays` / `getMemberCards` to the currently-active tab's content).
 */
const TAB_CONTAINER_TESTID = Object.freeze({
  info: testIds.voter.entityDetail.infoTab,
  children: testIds.voter.entityDetail.childrenTab,
  opinions: testIds.voter.entityDetail.opinionsTab
}) as Readonly<Record<'info' | 'children' | 'opinions', string>>;

export function createEntityDetails(page: Page) {
  /**
   * Currently-active tab container — probed by checking each container's visibility; the first visible one wins. Used internally by `getInfoItems` / `getQuestionDisplays`.
   */
  function activeContainer(): Locator {
    return page
      .getByTestId(TAB_CONTAINER_TESTID.info)
      .or(page.getByTestId(TAB_CONTAINER_TESTID.children))
      .or(page.getByTestId(TAB_CONTAINER_TESTID.opinions));
  }

  /**
   * Assert the entity-details drawer is (not) visible via its container load anchor — the canonical voter-page paradigm.
   *
   * NOTE: no `goToPage` is exposed here. The entity-detail is a DRAWER opened from the results listing (`resultsPage.openEntityDetailsForCard`), not a standalone navigable page — there is no deep-link `page.goto` to the `ResultEntity` route across `tests/`. A goToPage taking the runtime-discovered entity id would be a freeform-URL smell. Callers open the drawer via the results fixture, then assert with `expectPageVisible`.
   */
  async function expectPageVisible(visible = true): Promise<void> {
    await expect(page.getByTestId(testIds.voter.entityDetail.container)).toBeVisible({ visible, timeout: 5_000 });
  }

  return {
    expectPageVisible,

    /**
     * Click the matching tab via role + i18n label (mapped from SETTINGS keyword).
     */
    async selectTab(tabType: 'info' | 'children' | 'opinions'): Promise<void> {
      const details = page.getByTestId(testIds.voter.results.entityDetails);
      await details.getByRole('tab', { name: TAB_LABELS[tabType] }).click();
    },

    /**
     * Assert the tab-list contains exactly the expected SETTINGS keywords in the given order.
     */
    async expectTabs(expectedTypes: Array<'info' | 'children' | 'opinions'>): Promise<void> {
      const details = page.getByTestId(testIds.voter.results.entityDetails);
      const tabs = details.getByRole('tab');
      await expect(tabs).toHaveCount(expectedTypes.length);
      for (let i = 0; i < expectedTypes.length; i++) {
        await expect(tabs.nth(i)).toHaveAccessibleName(TAB_LABELS[expectedTypes[i]]);
      }
    },

    /**
     * All `info-item` elements inside the currently-active tab container.
     */
    getInfoItems(): Locator {
      return activeContainer().getByTestId(testIds.voter.results.infoItem);
    },

    /**
     * Hard-assert exactly one info-item matches both label + value regex/substring matchers. Accepts regex/substring to tolerate the `[<id-token>]` prefix in displayed strings.
     */
    async expectInfoItem(label: RegExp | string, value: RegExp | string): Promise<void> {
      const item = this.getInfoItems().filter({ hasText: label }).filter({ hasText: value });
      await expect(item).toHaveCount(1);
    },

    /**
     * All `opinion-question` blocks inside the currently-active opinions tab container.
     */
    getQuestionDisplays(): Locator {
      return activeContainer().getByTestId(testIds.voter.entityDetail.opinionQuestion);
    },

    /**
     * Assert a question display matches `target` (heading text), with optional matchers for voter / entity answers, numSelected count, and infoText (missing-answer marker text).
     *
     * Uses `filter({ hasText: target })` on the opinion-question div directly (more robust than a heading-role filter, which fails to match against the [<id>] prefix on heading text).
     */
    async expectQuestionDisplay(
      target: RegExp | string,
      options?: {
        voterAnswer?: RegExp | string;
        numSelected?: number;
        /**
         * Count of CHECKED voter inputs (radios + checkboxes unioned). For MultipleChoiceCategorical (checkbox) displays the voter answer is ≥1 checked checkbox — the radio-only reads used by single-select types are invisible to it.
         */
        voterSelectedCount?: number;
        /**
         * Count of ENTITY selected-answer markers inside the block. A multi-select answer has as many as it has choices.
         */
        entitySelectedCount?: number;
        infoText?: RegExp | string;
      }
    ): Promise<void> {
      const block = this.getQuestionDisplays().filter({ hasText: target });
      await expect(block).toHaveCount(1);
      if (options?.numSelected !== undefined) {
        // Voter-side reads union checked radios AND checked checkboxes so checkbox multi-choice displays are counted; single-select types have zero checkboxes so the union is a no-op for them.
        const voterChecked = block
          .getByRole('radio', { checked: true })
          .or(block.getByRole('checkbox', { checked: true }));
        const entitySelected = block.getByTestId(testIds.voter.entityDetail.entitySelectedAnswer);
        await expect(voterChecked.or(entitySelected)).toHaveCount(options.numSelected);
      }
      if (options?.voterSelectedCount !== undefined) {
        const voterChecked = block
          .getByRole('radio', { checked: true })
          .or(block.getByRole('checkbox', { checked: true }));
        await expect(voterChecked).toHaveCount(options.voterSelectedCount);
      }
      if (options?.entitySelectedCount !== undefined) {
        const entitySelected = block.getByTestId(testIds.voter.entityDetail.entitySelectedAnswer);
        await expect(entitySelected).toHaveCount(options.entitySelectedCount);
      }
      if (options?.infoText !== undefined) {
        // reason: infoText asserts the localized missing-answer marker message (e.g. "hasn't answered") rendered inside the question display block.
        // The message element carries no data-testid, so this stays a text-content assertion scoped to the already-resolved `block` locator.
        // eslint-disable-next-line playwright/no-restricted-locators
        await expect(block.getByText(options.infoText)).toBeVisible();
      }
      if (options?.voterAnswer !== undefined) {
        const voter = block.getByRole('radio', { checked: true }).or(block.getByRole('checkbox', { checked: true }));
        await expect(voter).toHaveAccessibleName(options.voterAnswer);
      }
    },

    /**
     * Assert the values listed under the number scale inside the question block matching `target`: the voter's, marked on the line by `number-scale-voter-marker`, and the entity's, by `number-scale-entity-marker`.
     */
    async expectNumberQuestionDisplay(
      target: RegExp | string,
      { voterValue, entityValue }: { voterValue?: number; entityValue?: number }
    ): Promise<void> {
      const block = this.getQuestionDisplays().filter({ hasText: target });
      await expect(block).toHaveCount(1);
      const scale = block.getByTestId(testIds.voter.questions.numberScaleInput);
      await expect(scale).toBeVisible();
      for (const [value, marker] of [
        [voterValue, testIds.voter.questions.numberScaleVoterMarker],
        [entityValue, testIds.voter.questions.numberScaleEntityMarker]
      ] as const)
        await expect(scale.getByTestId(marker)).toHaveCount(value === undefined ? 0 : 1);
      const values = [voterValue, entityValue].filter((value) => value !== undefined).sort((a, b) => a - b);
      await expect(scale.getByTestId(testIds.voter.questions.numberScaleValues).getByRole('listitem')).toHaveText(
        values.map((value) => new RegExp(`\\D${value}$`))
      );
    },

    /**
     * Outer member-cards under the currently-active children/members tab container. The EntityCard.svelte conditional testid means `entity-card` is set on outer cards only — subcards carry `entity-card-subcard`. So getByTestId('entity-card') already excludes subcards. NO hasNot filter (which would also exclude outer cards that contain subcards as descendants).
     */
    getMemberCards(): Locator {
      return page.getByTestId(TAB_CONTAINER_TESTID.children).getByTestId(testIds.voter.results.card);
    }
  };
}

export type EntityDetailsFixture = ReturnType<typeof createEntityDetails>;
