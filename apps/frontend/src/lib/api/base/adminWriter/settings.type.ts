import type { ProjectStatus, ResultsSection } from '@openvaa/app-shared';
import type { StoredMember } from '#lib/admin/settings/settingsForm.ts';
import type { MarkedStep } from '#lib/admin/setup/gettingStarted.ts';
import type { AdminRefusal } from './outcomes.type';

/** Reading and saving the settings and the texts of this writer's project. A save names the values it was made against, and only the changed ones are written. */
export interface SettingsAdminWriter {
  /**
   * Read the stored app settings as they are, unchecked and without the defaults.
   * @returns The stored object, empty for a project that has stored none, or a failure.
   */
  getStoredSettings(): Promise<{ type: 'success'; settings: unknown } | { type: 'failure' }>;
  /**
   * Read the project's own settings.
   * @returns The settings, or a failure.
   */
  getProjectSettings(): Promise<{ type: 'success'; project: ProjectSettings } | { type: 'failure' }>;
  /**
   * Read which types of entity voters can find in the results: those with a confirmed nomination whose entity, and everything it is under, is confirmed, and for alliances one with such an organization under it.
   * @returns Whether there is one, by type, or a failure.
   */
  getNominatedTypes(): Promise<{ type: 'success'; nominated: Record<ResultsSection, boolean> } | { type: 'failure' }>;
  /**
   * Set and remove members of the stored app settings. Every other member is kept.
   * @param expected - The members the save was made against, at least those of `changes`.
   * @param changes - The members to write; one without a `value` is removed.
   */
  saveAppSettings(expected: Array<StoredMember>, changes: Array<StoredMember>): Promise<SaveAppSettingsOutcome>;
  /**
   * Set and remove texts of the project's stored translation overrides. Every other text is kept.
   * @param expected - The texts the save was made against, at least those of `changes`.
   * @param changes - The texts to write; null removes one.
   */
  saveTextOverrides(expected: TextOverrides, changes: TextOverrides): Promise<SaveSettingsOutcome>;
  /**
   * Save the project's name, languages and openness to voters.
   * @param expected - The values the save was made against, at least those of `changes`, by setting.
   * @param changes - The new values, by setting.
   */
  saveProjectSettings(
    expected: Record<string, unknown>,
    changes: Record<string, unknown>
  ): Promise<SaveSettingsOutcome>;
  /**
   * Save app settings and the project's own settings together: both saves are made or neither.
   * @param app - What `saveAppSettings` takes, or null for none.
   * @param project - What `saveProjectSettings` takes, or null for none.
   */
  saveSettingsTogether(
    app: { expected: Array<StoredMember>; changes: Array<StoredMember> } | null,
    project: { expected: Record<string, unknown>; changes: Record<string, unknown> } | null
  ): Promise<SaveAppSettingsOutcome>;
  /**
   * Read the steps of getting started that are marked as done, by hand or by the setup.
   * @returns Them, without a stored name that is no such step, or a failure.
   */
  getMarkedSteps(): Promise<{ type: 'success'; steps: Array<MarkedStep> } | { type: 'failure' }>;
  /**
   * Mark a step of getting started as done, or take the mark away. The user marks a step by hand, and the setup marks its own when it saves it.
   * @param step - The step.
   * @param done - Whether it is marked.
   */
  markStep(step: MarkedStep, done: boolean): Promise<{ type: 'saved' } | AdminRefusal>;
}

/** A project's own settings, and its status, which an account's administrator sets. */
export type ProjectSettings = {
  name: string;
  open_for_voters: boolean;
  locales: Array<string> | null;
  default_locale: string;
  status: ProjectStatus;
};

/** The outcome of a save of app settings. `contestant-limit`: the Contestant App would serve an entity type that it does not serve now, and the project then has more contestants than it may. Nothing was saved. */
export type SaveAppSettingsOutcome = SaveSettingsOutcome | { type: 'contestant-limit' };

/** Texts of the applications by locale, by key; null for one the project does not override. */
export type TextOverrides = Record<string, Record<string, string | null>>;

/** The outcome of a save of settings. `changed`: a setting that the save names has been stored with another value since it was read, and nothing was saved. */
export type SaveSettingsOutcome = { type: 'saved' } | { type: 'changed' } | AdminRefusal;
