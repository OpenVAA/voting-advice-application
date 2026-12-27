export type SecondFactorFormProps = {
  /** `setUp` shows what the authenticator app is given and then asks for its code; `verify` asks for the code alone. */
  mode: 'setUp' | 'verify';
  /** Called once a right code has been confirmed. */
  afterDone: () => unknown;
};
