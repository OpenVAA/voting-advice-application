export type SubdomainFieldProps = {
  /**
   * The zone the subdomain lies under, shown greyed out after what is typed. Null on a deployment without one, where nothing is checked.
   */
  zone: string | null;
  /**
   * The name of the page's form action that answers `{ availability }`, a `SubdomainAvailability`, for the posted `subdomain`.
   */
  checkAction: string;
  /**
   * Further fields to post with each check, such as the account the subdomain is for.
   */
  checkFields?: Record<string, string>;
  /**
   * The name a subdomain is suggested from until the reader types one of their own.
   */
  suggestFrom?: string;
  /**
   * The label of the field. @default t('adminApp.common.subdomain.label')
   */
  label?: string;
  /**
   * What is typed. Bindable.
   */
  value?: string;
  /**
   * Why the subdomain was refused when the form was sent, shown while the field holds that subdomain.
   */
  error?: string;
  /**
   * The subdomain `error` is about, as the form was sent with it. Without it, a second refusal with the same text for another subdomain is not shown. @default what the field held when `error` last changed
   */
  refusedValue?: string;
  'data-testid'?: string;
};
