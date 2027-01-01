import { sameEntity } from './facts';
import { EDITOR_VIEWS, isEntityView, isEntryView, NOMINATED_VIEWS } from './views';
import type { TaskRoute, TaskState } from '#contestant/tasks/index.ts';
import type { ContestantFacts } from './facts';
import type { ConditionId, ContestantView, EntityRef, EntityView, Intent } from './views';

/**
 * # The Contestant App's view controller
 *
 * One pure function decides what a caller who asks for a view is shown: the view itself, another view in its place, another address, or the Admin App. The server loads and the browser ask it with the same facts, so no load, page or menu holds a rule of its own.
 *
 * The gate list (`#contestant/gates`) and the task state (`#contestant/tasks`) stay where they are: the first needed gate is a fact here, and the next step is read from the task state.
 */

/** What is shown for an intent. */
export type Resolution = {
  readonly view: ContestantView;
  readonly entity?: EntityRef;
  readonly questionId?: string;
  /** The gate shown, when the view is `gate`. */
  readonly gate?: string;
  /** The first condition of the asked view that was not met. */
  readonly unmet?: ConditionId;
  /** Whether the address changes: the resolution is of another intent than the asked one. */
  readonly forwarded: boolean;
  /** The first intent the asked one leads to, when the address changes. A server answers with this one, and the next request decides again on what it reads. */
  readonly via?: Intent;
  /** Set when the caller is sent to the Admin App instead; `entity` then names the entity's page there. */
  readonly leaves?: 'adminApp';
  /** The first fact that was not read and that the decision would have needed next. */
  readonly pending?: keyof ContestantFacts;
};

/** Decides what is shown for an intent, as far as the facts reach. */
export function resolve(facts: ContestantFacts, intent: Intent): Resolution {
  return decide(facts, intent, undefined, undefined);
}

function decide(
  facts: ContestantFacts,
  intent: Intent,
  first: ConditionId | undefined,
  via: Intent | undefined
): Resolution {
  const { view, entity, questionId } = intent;
  const forwarded = first !== undefined;
  const shown = { view, forwarded, ...(entity && { entity }), ...(questionId && { questionId }), unmet: first, via };
  const show = (): Resolution => shown;
  const wait = (pending: keyof ContestantFacts): Resolution => ({ ...shown, pending });
  const inPlace = (other: ContestantView, unmet: ConditionId, rest?: Partial<Resolution>): Resolution => ({
    ...shown,
    view: other,
    unmet: first ?? unmet,
    ...rest
  });
  const forward = (to: Intent, unmet: ConditionId): Resolution => decide(facts, to, first ?? unmet, via ?? to);
  const leave = (unmet: ConditionId, to?: EntityRef): Resolution => ({
    view,
    forwarded: true,
    leaves: 'adminApp',
    unmet: first ?? unmet,
    ...(to && { entity: to })
  });
  const login: Intent = { view: 'login' };
  const home: Intent = { view: 'home' };

  if (isEntryView(view)) {
    if (facts.signedIn) return forward(home, 'signedOut');
    if (view === 'register' || view === 'registerCodeEmail' || view === 'registerCodeSignIn') {
      if (!facts.registration) return wait('registration');
      if (view === 'register' ? !facts.registration.any : !facts.registration.code)
        return forward(login, 'registrationOffered');
      if (view !== 'register' && facts.entry && facts.entry.code !== (view === 'registerCodeEmail' ? 'valid' : 'used'))
        return forward({ view: 'register' }, 'entryHeld');
    }
    return show();
  }
  if (view === 'emailSent')
    return facts.entry && !facts.entry.linkRequest ? forward(login, 'entryHeld') : show();
  if (view === 'forgotPassword' || view === 'help' || view === 'privacy') return show();

  if (!facts.signedIn) return forward(login, 'signedIn');
  if (view === 'passwordReset') return show();

  const { admin } = facts;
  if (!admin) return wait('admin');
  if (admin.kind === 'only') return leave('editsHere');
  if (admin.kind === 'refused') return leave('editsHere', admin.entity);
  const actsAs = admin.kind === 'actsAs' && sameEntity(admin.entity, entity) ? admin.entity : undefined;

  if (!actsAs) {
    if (facts.gate === undefined) return wait('gate');
    if (facts.gate !== null) return inPlace('gate', 'gatesPassed', { gate: facts.gate });
    if (view === 'settings') return show();

    const { entities } = facts;
    if (entities === undefined) return wait('entities');
    if (view === 'home') {
      if (entities === null) return inPlace('readFailed', 'entitiesRead');
      if (entities.length === 0) return inPlace('nothingToEdit', 'hasEntity');
      if (entities.length === 1) return forward({ view: 'entityHome', entity: entities[0] }, 'hasEntity');
      return { ...shown, view: 'selectEntity' };
    }
    if (!isEntityView(view)) return show();
    if (!entity)
      return entities?.length === 1 ? forward({ ...intent, entity: entities[0] }, 'hasEntity') : forward(home, 'hasEntity');
    if (!entities?.some((own) => sameEntity(own, entity))) return forward(home, 'ownEntity');
  }
  if (!isEntityView(view) || !entity) return show();

  const read = facts.entity;
  if (!read || !sameEntity(read.ref, entity)) return wait('entity');
  if (read.read === 'failed') return inPlace('entityReadFailed', 'entityRead');
  if (read.read === 'missing') {
    if (actsAs) return leave('entityRead');
    // The app root leads a user with one entity straight back here.
    return facts.entities?.length === 1 ? inPlace('entityReadFailed', 'entityRead') : forward(home, 'entityRead');
  }

  if (NOMINATED_VIEWS.includes(view)) {
    if (read.hasNomination === undefined) return wait('entity');
    if (!read.hasNomination) return forward({ view: 'entityHome', entity }, 'nominated');
  }
  if (EDITOR_VIEWS.includes(view)) {
    if (read.editorOpen === undefined) return wait('entity');
    if (!read.editorOpen) return forward({ view: 'nominations', entity }, 'editorOpen');
  }
  if (view === 'preview') {
    if (read.previewOpen === undefined) return wait('entity');
    if (!read.previewOpen) return forward({ view: 'entityHome', entity }, 'previewOpen');
  }
  return show();
}

/** Whether each view of an entity can be opened now, and the condition that closes it. */
export function availability(
  facts: ContestantFacts,
  entity: EntityRef,
  views: ReadonlyArray<EntityView>
): Array<{ view: EntityView; available: boolean; unmet?: ConditionId }> {
  return views.map((view) => {
    const { view: shown, unmet, forwarded, leaves, pending } = resolve(facts, { view, entity });
    const available = shown === view && !forwarded && !leaves && !pending;
    return { view, available, ...(!available && unmet && { unmet }) };
  });
}

const TASK_VIEWS: Readonly<Record<TaskRoute['route'], EntityView>> = {
  ContestantAppNominations: 'nominations',
  ContestantAppNominationElections: 'nominationElections',
  ContestantAppProfile: 'profile',
  ContestantAppQuestions: 'questions',
  ContestantAppQuestion: 'question',
  ContestantAppEntityHome: 'entityHome',
  ContestantAppPreview: 'preview'
};

/** The intent of a route the task state names. */
export function intentOfTaskRoute(route: TaskRoute, entity: EntityRef): Intent {
  return {
    view: TASK_VIEWS[route.route],
    entity,
    ...(route.route === 'ContestantAppQuestion' && { questionId: route.questionId })
  };
}

/** The next logical step of an entity: its first incomplete task, the preview once all are complete, or nothing while the state is not known. */
export function suggest(state: TaskState, entity: EntityRef): Intent | undefined {
  if (!state.known) return undefined;
  if (state.nextStep) return intentOfTaskRoute(state.nextStep.route, entity);
  return state.allComplete && state.previewOpen ? { view: 'preview', entity } : undefined;
}

const REASONS: Readonly<Record<ConditionId, string>> = {
  signedOut: 'The caller is signed in, and this screen is for signing in or registering.',
  registrationOffered: 'The project does not offer this way of registering.',
  entryHeld: 'The registration code or link request this screen continues is not held.',
  signedIn: 'The view needs a signed-in user.',
  editsHere: 'The administrator has nothing to edit in this app here.',
  gatesPassed: 'The user must first pass a gate.',
  entitiesRead: "The list of the user's entities could not be read.",
  hasEntity: 'The view is not about one entity the user edits.',
  ownEntity: 'The user does not edit this entity.',
  entityRead: "The entity's data could not be read.",
  nominated: 'The entity has no nomination yet.',
  editorOpen: 'The nominations cannot be edited now.',
  previewOpen: 'A required question has no answer yet.'
};

/** Why a resolution is not the asked view, in plain words for a program that drives the app. */
export function explain(resolution: Resolution): string | undefined {
  return resolution.unmet && REASONS[resolution.unmet];
}
