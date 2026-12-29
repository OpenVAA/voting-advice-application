/** The actions of the administrator audit log that concern a project and no entity: those its `scope_action` check constraint lists, without the ones on an account. */
export const PROJECT_AUDIT_ACTIONS = [
  'grant.claim',
  'grant.revoke',
  'grant.assign',
  'invitation.insert',
  'invitation.delete',
  'project.create',
  'project.status',
  'domain.insert',
  'domain.primary',
  'domain.verify',
  'domain.unverify',
  'domain.delete',
  'settings.write',
  'customization.write',
  'project.features',
  'contact.opt_in',
  'project.locales',
  'project.open',
  'project.delete',
  'support.update',
  'support.delete',
  'nominations.compare',
  'suspension.add',
  'suspension.lift',
  'template.publish',
  'template.withdraw',
  'project.plan',
  'project.extras',
  'program.change'
] as const;

/** An action of a project's history. */
export type ProjectAuditAction = (typeof PROJECT_AUDIT_ACTIONS)[number];
