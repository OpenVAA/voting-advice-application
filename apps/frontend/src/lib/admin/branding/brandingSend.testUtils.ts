import { UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import type { BrandingCommand, BrandingPayload, BrandingSend } from './brandingSend';

/** A `send` for the branding forms that calls nothing, and keeps what each form sent. */
export type RecordedSend = {
  send: BrandingSend;
  /** The Commands the rendered forms are for. */
  bound: Array<BrandingCommand>;
  /** Each form sent, with the payload it built. */
  sent: Array<{ command: BrandingCommand; payload: BrandingPayload | undefined }>;
};

/** Build a {@link RecordedSend}. */
export function recordSend(): RecordedSend {
  const bound: RecordedSend['bound'] = [];
  const sent: RecordedSend['sent'] = [];
  return {
    bound,
    sent,
    send: (command, payloadOf) => {
      bound.push(command);
      return {
        run: async (formData) => {
          sent.push({ command, payload: payloadOf(formData) });
          return UNANSWERED;
        }
      };
    }
  };
}

/** Submit a form as its Save does, but without the browser's check of its fields. */
export function submitForm(form: HTMLFormElement): void {
  form.dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
}
