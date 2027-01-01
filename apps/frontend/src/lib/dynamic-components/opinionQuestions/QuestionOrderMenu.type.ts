import type { SvelteHTMLElements } from 'svelte/elements';
import type { MenuProps } from '#lib/components/menu/index.ts';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';

export type QuestionOrderMenuProps = Omit<SvelteHTMLElements['div'], 'children'> &
  Pick<MenuProps, 'align'> & {
    /**
     * The order in effect.
     */
    order: QuestionOrder;
    /**
     * The orders to choose from.
     */
    orders: ReadonlyArray<QuestionOrder>;
    /**
     * Callback for when the user chooses an order.
     */
    onOrder?: (order: QuestionOrder) => void;
  };
