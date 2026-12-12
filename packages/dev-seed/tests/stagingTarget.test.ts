/**
 * The staging gate a hosted load run passes: the target URL, the confirmed ref and the ref committed in the staging tfvars.
 */

import { describe, expect, it } from 'vitest';
import { assertStagingTarget, parseStagingProjectRef, readStagingTfvars } from '../src/stagingTarget';

const STAGING_REF = 'cofbsatfrdysyphajsky';

describe('assertStagingTarget', () => {
  it('admits the staging URL when the confirmed ref equals its subdomain and the staging ref', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, STAGING_REF, STAGING_REF)).not.toThrow();
  });

  it('refuses another hosted project even when the confirmed ref equals its subdomain', () => {
    expect(() =>
      assertStagingTarget('https://abcdefghijklmnopqrst.supabase.co', 'abcdefghijklmnopqrst', STAGING_REF)
    ).toThrow(/not the staging project/);
  });

  it('refuses the staging URL without a confirmed ref, or with a different one', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, undefined, STAGING_REF)).toThrow(
      /--confirm-ref/
    );
    expect(() =>
      assertStagingTarget(`https://${STAGING_REF}.supabase.co`, 'abcdefghijklmnopqrst', STAGING_REF)
    ).toThrow(/--confirm-ref/);
  });

  it('refuses a host that is not a hosted Supabase project, or plain http', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.example.org`, STAGING_REF, STAGING_REF)).toThrow();
    expect(() => assertStagingTarget(`http://${STAGING_REF}.supabase.co`, STAGING_REF, STAGING_REF)).toThrow();
    expect(() =>
      assertStagingTarget(`https://${STAGING_REF}.supabase.co.evil.example`, STAGING_REF, STAGING_REF)
    ).toThrow();
  });

  it('refuses when the staging ref could not be read', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, STAGING_REF, '')).toThrow();
  });
});

describe('parseStagingProjectRef', () => {
  it('reads project_ref from the tfvars text', () => {
    expect(
      parseStagingProjectRef('public_origin = "x"\n\nproject_ref     = "cofbsatfrdysyphajsky"\nregion = "r"\n')
    ).toBe(STAGING_REF);
  });

  it('fails when the file names no project_ref', () => {
    expect(() => parseStagingProjectRef('region = "r"\n')).toThrow(/project_ref/);
  });

  it('reads the committed staging tfvars from the repository', () => {
    expect(parseStagingProjectRef(readStagingTfvars())).toBe(STAGING_REF);
  });

  it('reads a project_ref line with a trailing comment', () => {
    expect(parseStagingProjectRef('project_ref = "cofbsatfrdysyphajsky" # the staging project\n')).toBe(STAGING_REF);
  });

  it('refuses a project_ref assigned twice', () => {
    expect(() =>
      parseStagingProjectRef('project_ref = "cofbsatfrdysyphajsky"\nproject_ref = "aaaaaaaaaaaaaaaaaaaa"\n')
    ).toThrow(/assigned 2 times/);
  });
});
