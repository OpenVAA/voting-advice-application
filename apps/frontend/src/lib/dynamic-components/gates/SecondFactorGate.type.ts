import type { Snippet } from 'svelte';
import type { SecondFactorFormProps } from '#lib/dynamic-components/secondFactor/index.ts';

export type SecondFactorGateProps = Partial<Pick<SecondFactorFormProps, 'mode' | 'afterDone'>> & {
  /** The way out offered in place of the code, such as the app's Log out. */
  action: Snippet;
  /** The test id of the view's root. */
  testId: string;
};
