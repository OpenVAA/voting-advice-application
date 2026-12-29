import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commandForm, redirectOnSuccess } from './commandForm';
import type { CommandFormOptions } from './commandForm';

const { applyAction, refreshAll } = vi.hoisted(() => ({ applyAction: vi.fn(), refreshAll: vi.fn() }));
vi.mock('$app/forms', () => ({ applyAction }));
vi.mock('$app/navigation', () => ({ refreshAll }));

const SAVED = { type: 'success', status: 200, data: { type: 'saved' } } as const;
const CHANGED = { type: 'failure', status: 409, data: { type: 'changed' } } as const;

/** A form sent as a Command, its one field changed by the user. */
function mount(options: CommandFormOptions) {
  document.body.innerHTML =
    '<form><input name="name" value="stored"><button name="how" value="twice">Save</button></form>';
  const form = document.querySelector('form')!;
  const field = document.querySelector('input')!;
  field.value = 'edited';
  const action = commandForm(form, options);
  const submitter = document.querySelector('button')!;
  return { field, action, send: () => form.requestSubmit(submitter) };
}

beforeEach(() => {
  applyAction.mockReset();
  refreshAll.mockReset();
  history.replaceState(null, '', '/admin/questions?status=draft');
});

describe('a form sent as a Command', () => {
  it('calls it with the fields and the button pressed, and then shows the page anew with the reply', async () => {
    const run = vi.fn(async (_formData: FormData) => SAVED);
    const { field, send } = mount({ run });
    send();
    await vi.waitFor(() => expect(applyAction).toHaveBeenCalled());
    expect(Object.fromEntries(run.mock.calls[0][0])).toEqual({ name: 'edited', how: 'twice' });
    expect(field.value).toBe('stored');
    expect(refreshAll).toHaveBeenCalledOnce();
    expect(applyAction).toHaveBeenCalledWith({ location: '/admin/questions?status=draft', ...SAVED });
  });

  it('keeps what was written when it is refused', async () => {
    const { field, send } = mount({ run: async () => CHANGED });
    send();
    await vi.waitFor(() => expect(applyAction).toHaveBeenCalledWith(expect.objectContaining(CHANGED)));
    expect(field.value).toBe('edited');
    expect(refreshAll).not.toHaveBeenCalled();
  });

  it('is not sent when cancelled', async () => {
    const run = vi.fn(async () => SAVED);
    const { send } = mount({ run, submit: ({ cancel }) => cancel() });
    send();
    expect(run).not.toHaveBeenCalled();
  });

  it('leaves the reply to the page that asks for it', async () => {
    const answered = vi.fn();
    const { send } = mount({ run: async () => SAVED, submit: () => answered });
    send();
    await vi.waitFor(() => expect(answered).toHaveBeenCalledWith({ result: SAVED, update: expect.any(Function) }));
    expect(applyAction).not.toHaveBeenCalled();
    await answered.mock.calls[0][0].update({ reset: false, refreshAll: false });
    expect(refreshAll).not.toHaveBeenCalled();
    expect(applyAction).toHaveBeenCalledOnce();
  });

  it('shows no reply on another page, but follows a redirect', async () => {
    const redirect = { type: 'redirect', status: 303, location: '/admin/questions/1' } as const;
    for (const [result, calls] of [
      [CHANGED, 0],
      [redirect, 1]
    ] as const) {
      const run = vi.fn(async () => {
        history.replaceState(null, '', '/admin/elections');
        return result;
      });
      const submit = vi.fn<NonNullable<CommandFormOptions['submit']>>(() => async ({ update }) => {
        await update();
        done();
      });
      const done = vi.fn();
      history.replaceState(null, '', '/admin/questions');
      mount({ run, submit }).send();
      await vi.waitFor(() => expect(done).toHaveBeenCalled());
      expect(applyAction).toHaveBeenCalledTimes(calls);
    }
  });

  it('uses the newest options, and none once removed', async () => {
    const first = vi.fn(async () => SAVED);
    const second = vi.fn(async () => SAVED);
    const { action, send } = mount({ run: first });
    action.update({ run: second });
    send();
    await vi.waitFor(() => expect(applyAction).toHaveBeenCalled());
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    action.destroy();
    document.querySelector('form')!.addEventListener('submit', (event) => event.preventDefault());
    send();
    expect(second).toHaveBeenCalledOnce();
  });
});

describe('redirectOnSuccess', () => {
  it('goes to the page of what was created, and passes a refusal on', () => {
    const created = { type: 'success', status: 200, data: { id: '1' } } as const;
    expect(redirectOnSuccess(created, ({ id }) => `/admin/questions/${id}`)).toEqual({
      type: 'redirect',
      status: 303,
      location: '/admin/questions/1'
    });
    expect(redirectOnSuccess(CHANGED, () => '/')).toBe(CHANGED);
  });
});
