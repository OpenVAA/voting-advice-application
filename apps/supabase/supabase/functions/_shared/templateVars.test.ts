/**
 * Template placeholder substitution tests.
 *
 * The behaviour is one sentence wide -- a placeholder written `{{ varname }}` with surrounding spaces renders -- but the risk is wider: the pattern also has to keep resolving every placeholder the product already uses, and those are produced by SQL rather than written by hand.
 *
 * SO THE FIXTURE IS ENUMERATED FROM THE TREE, NOT FROM THE EXAMPLES. `REAL_VARS` below is the complete set of keys `public.resolve_email_variables` can emit, read off `apps/supabase/supabase/schema/502-email-helpers.sql` rather than paraphrased: two candidate keys, one organization key and two nomination keys. Two of the five are THREE segments deep (`nomination.constituency.name`, `nomination.election.name`), and a pattern written against two-segment examples alone would reject a live production key that nothing else would catch.
 *
 * No mocks and no network: every function here is pure.
 */

import { describe, expect, it } from 'vitest';
import { renderInOneLanguage, renderTemplate, renderTemplateHtml } from './templateVars';

/**
 * Every key `resolve_email_variables` can put in the `variables` JSONB, each with a text in one language, as `renderInOneLanguage` hands them to the renderers.
 */
const REAL_VARS: Record<string, string> = {
  'candidate.first_name': 'Ada',
  'candidate.last_name': 'Lovelace',
  'organization.name': 'Analytical Engine Party',
  'nomination.constituency.name': 'Helsinki',
  'nomination.election.name': 'Parliamentary Election 2027'
};

/** A worked example, kept alongside the real keys so both the undotted and the dotted shape are exercised by every whitespace case. */
const VARS: Record<string, string> = { name: 'Ada', 'candidate.first_name': 'Ada' };

describe('renderTemplate (REVIEW-EDGE-03)', () => {
  it('substitutes a placeholder written with no inner spaces', () => {
    // The no-space form, pinned first: whatever the whitespace tolerance adds, that shape must keep working.
    expect(renderTemplate('Hei {{name}}!', VARS)).toBe('Hei Ada!');
  });

  it('substitutes a placeholder written with one space on each side, identically to the no-space form', () => {
    // The behaviour itself. Asserting equality with the no-space rendering rather than against a literal is what makes this a statement about the TWO forms agreeing.
    expect(renderTemplate('Hei {{ name }}!', VARS)).toBe(renderTemplate('Hei {{name}}!', VARS));
    expect(renderTemplate('Hei {{ name }}!', VARS)).toBe('Hei Ada!');
  });

  it('substitutes a placeholder padded with two spaces on each side', () => {
    // `\s*` is a quantifier, not a single optional space; this is the assertion that says so.
    expect(renderTemplate('Hei {{  name  }}!', VARS)).toBe('Hei Ada!');
  });

  it('substitutes a placeholder padded with tab characters', () => {
    // A template pasted out of an editor carries tabs as readily as spaces, and `\s` covers both -- stated as a test because "whitespace" is otherwise read as "space".
    expect(renderTemplate('Hei {{\tname\t}}!', VARS)).toBe('Hei Ada!');
  });

  it('resolves a dotted key through the flat lookup, with and without surrounding spaces', () => {
    // The flat-lookup contract as behaviour: `candidate.first_name` is ONE key whose text contains a dot, so the value comes from `vars['candidate.first_name']` and never from a walk into `vars.candidate`.
    expect(renderTemplate('Hei {{candidate.first_name}}!', VARS)).toBe('Hei Ada!');
    expect(renderTemplate('Hei {{ candidate.first_name }}!', VARS)).toBe('Hei Ada!');
  });

  it('resolves every key resolve_email_variables can actually emit, including the three-segment ones', () => {
    // The regression this file exists to prevent: a pattern written against the two-segment examples would silently stop rendering the nomination keys, which are the only three-segment keys in the product. Both whitespace forms are checked for each real key, because the whitespace tolerance is what is under test.
    for (const key of Object.keys(REAL_VARS)) {
      expect(renderTemplate(`x {{${key}}} y`, REAL_VARS), `tight form of ${key}`).toBe(`x ${REAL_VARS[key]} y`);
      expect(renderTemplate(`x {{ ${key} }} y`, REAL_VARS), `spaced form of ${key}`).toBe(`x ${REAL_VARS[key]} y`);
    }
  });

  it('proves the flat lookup is flat, by resolving a dotted key from a map with no nested object at all', () => {
    // The negative control for the flat lookup. `REAL_VARS` has no `nomination` property, so if the dotted group were resolved as a path this would render the pass-through instead of the value. It cannot pass under a traversal implementation.
    expect('nomination' in REAL_VARS, 'the map must be flat for this control to mean anything').toBe(false);
    expect(renderTemplate('{{nomination.election.name}}', REAL_VARS)).toBe('Parliamentary Election 2027');
  });

  it('leaves an unknown key in the output exactly as written, braces and all', () => {
    // The pass-through behaviour, kept deliberately: `resolve_email_variables` returns an EMPTY variables object for a user with neither a candidate nor a party role, so this is a live path and not a curiosity.
    expect(renderTemplate('Hei {{unknown_key}}!', VARS)).toBe('Hei {{unknown_key}}!');
    expect(renderTemplate('Hei {{ unknown_key }}!', VARS)).toBe('Hei {{ unknown_key }}!');
    expect(renderTemplate('Hei {{candidate.first_name}}!', {})).toBe('Hei {{candidate.first_name}}!');
  });

  it('does not match an empty placeholder, with or without inner spaces', () => {
    // `\w+` requires at least one character, so `{{}}` is not a placeholder at all and must survive untouched rather than becoming the empty string. Stated as a test because the whitespace tolerance is exactly what could make `{{ }}` match.
    expect(renderTemplate('a {{}} b', VARS)).toBe('a {{}} b');
    expect(renderTemplate('a {{ }} b', VARS)).toBe('a {{ }} b');
    expect(renderTemplate('a {{\t}} b', VARS)).toBe('a {{\t}} b');
  });

  it('substitutes every placeholder in a string in one pass', () => {
    // Mixed spacing in one template on purpose: a real subject line is edited by more than one person.
    expect(
      renderTemplate('{{ candidate.first_name }} {{candidate.last_name}}, {{ organization.name }}', REAL_VARS)
    ).toBe('Ada Lovelace, Analytical Engine Party');
  });

  it('does not recurse into a substituted value that itself looks like a placeholder', () => {
    // `String.prototype.replace` does not re-scan what it inserted, and that is a security property rather than an implementation detail: values arrive from the database, so a name containing `{{ ... }}` must be inert text and not a second lookup.
    expect(renderTemplate('{{name}}', { name: '{{name}}', evil: 'resolved' })).toBe('{{name}}');
    expect(renderTemplate('{{name}}', { name: '{{evil}}', evil: 'resolved' })).toBe('{{evil}}');
  });

  it('substitutes a key that is present with an empty value, rather than passing it through', () => {
    // CHARACTERISATION, NOT A RULING. Nothing decides the present-but-empty case. This asserts what the code does -- `??` falls back only on null and undefined, so an empty string is a value and is substituted -- so that the behaviour is documented and any change to it is deliberate. It does not settle whether that behaviour is the desired one.
    expect(renderTemplate('Hei {{name}}!', { name: '' })).toBe('Hei !');
    expect(renderTemplate('Hei {{ name }}!', { name: '' })).toBe('Hei !');
  });
});

describe('renderTemplateHtml (162-REVIEW WR-02)', () => {
  it('escapes every substituted value, so an entity name cannot inject markup', () => {
    expect(
      renderTemplateHtml('<p>Hei {{ candidate.first_name }}</p>', {
        'candidate.first_name': '<a href="https://evil.example">x</a> & \'y\''
      })
    ).toBe('<p>Hei &lt;a href=&quot;https://evil.example&quot;&gt;x&lt;/a&gt; &amp; &#39;y&#39;</p>');
  });

  it('leaves the template markup and unknown placeholders as written', () => {
    expect(renderTemplateHtml('<b>{{ missing }}</b>', {})).toBe('<b>{{ missing }}</b>');
  });

  it('agrees with renderTemplate on values that carry no HTML-special character', () => {
    const vars = { 'organization.name': 'Puolue', 'nomination.election.name': 'Vaalit 2027' };
    const text = '{{organization.name}} / {{ nomination.election.name }}';
    expect(renderTemplateHtml(text, vars)).toBe(renderTemplate(text, vars));
  });
});

describe('renderInOneLanguage', () => {
  const templates = {
    sv: { subject: 'Val', body: '<p>Hej {{ candidate.first_name }}, {{organization.name}}</p>' },
    en: { subject: 'Election', body: '<p>Hello {{ candidate.first_name }}, {{organization.name}}</p>' },
    fi: { subject: 'Vaalit', body: '<p>Hei {{ candidate.first_name }}, {{organization.name}}</p>' }
  };
  /** A recipient who prefers Swedish in a project whose default is Finnish. */
  function render(organizationName: unknown, sent: Record<string, { subject: string; body: string }> = templates) {
    return renderInOneLanguage({
      preferred: 'sv',
      projectDefault: 'fi',
      templates: sent,
      variables: { 'candidate.first_name': 'Ada', 'organization.name': organizationName }
    });
  }

  it('writes the mail in the preferred locale when the template and every name exist in it', () => {
    expect(render({ fi: 'Puolue', sv: 'Partiet' })).toEqual({
      locale: 'sv',
      subject: 'Val',
      text: '<p>Hej Ada, Partiet</p>',
      html: '<p>Hej Ada, Partiet</p>'
    });
  });

  it('writes the whole mail in the default locale when a name it uses is missing in the preferred one', () => {
    expect(render({ fi: 'Puolue', en: 'Party' })).toMatchObject({
      locale: 'fi',
      subject: 'Vaalit',
      text: '<p>Hei Ada, Puolue</p>'
    });
  });

  it('writes the whole mail in the default locale when there is no template in the preferred one', () => {
    expect(render({ fi: 'Puolue', sv: 'Partiet' }, { en: templates.en, fi: templates.fi })).toMatchObject({
      locale: 'fi',
      text: '<p>Hei Ada, Puolue</p>'
    });
  });

  it('gives no mail when a name is missing in the default locale too, whatever other language holds it', () => {
    expect(render({ en: 'Party' })).toBeNull();
    expect(render({})).toBeNull();
    expect(render(null)).toBeNull();
  });

  it('gives no mail when neither locale has a template, rather than sending another language', () => {
    expect(render({ fi: 'Puolue', sv: 'Partiet' }, { en: templates.en })).toBeNull();
  });

  it('gives no mail when the preferred locale lacks a name and the default lacks a template', () => {
    expect(render({ fi: 'Puolue' }, { sv: templates.sv })).toBeNull();
  });

  it('looks at the names of the subject as well as of the body', () => {
    const subjects = {
      sv: { subject: '{{nomination.election.name}}', body: 'Hej' },
      fi: { subject: '{{nomination.election.name}}', body: 'Hei' }
    };
    function inSubject(name: Record<string, string>) {
      return renderInOneLanguage({
        preferred: 'sv',
        projectDefault: 'fi',
        templates: subjects,
        variables: { 'nomination.election.name': name }
      });
    }
    expect(inSubject({ fi: 'Vaalit' })).toMatchObject({ locale: 'fi', subject: 'Vaalit', text: 'Hei' });
    expect(inSubject({ en: 'Election' })).toBeNull();
  });

  it('ignores a missing name the template does not use', () => {
    const plain = { sv: { subject: 'Val', body: 'Hej {{candidate.first_name}}' } };
    expect(render({}, plain)).toMatchObject({ locale: 'sv', text: 'Hej Ada' });
  });

  it('leaves the placeholder of a recipient without the entity as written, in the preferred locale', () => {
    expect(renderInOneLanguage({ preferred: 'sv', projectDefault: 'fi', templates, variables: {} })).toMatchObject({
      locale: 'sv',
      text: '<p>Hej {{ candidate.first_name }}, {{organization.name}}</p>'
    });
  });

  it('counts a blank or non-string text as missing', () => {
    expect(render({ sv: ' ', fi: 'Puolue' })).toMatchObject({ locale: 'fi' });
    expect(render({ sv: 7, fi: 'Puolue' })).toMatchObject({ locale: 'fi' });
  });

  it('reads a name under another region of the same language, never under another language', () => {
    expect(render({ 'sv-FI': 'Partiet', fi: 'Puolue' })).toMatchObject({
      locale: 'sv',
      text: '<p>Hej Ada, Partiet</p>'
    });
    const regional = renderInOneLanguage({
      preferred: 'es-CO',
      projectDefault: 'en',
      templates: { 'es-CO': { subject: '{{organization.name}}', body: '' } },
      variables: { 'organization.name': { est: 'Erakond', 'es-ES': 'Región', es: 'Partido' } }
    });
    expect(regional).toMatchObject({ locale: 'es-CO', subject: 'Partido' });
    expect(render({ svx: 'Annat' })).toBeNull();
  });

  it('escapes a name in the HTML part alone', () => {
    expect(render({ sv: 'A & B' })).toMatchObject({
      text: '<p>Hej Ada, A & B</p>',
      html: '<p>Hej Ada, A &amp; B</p>'
    });
  });

  it('never takes a prototype member for a template', () => {
    expect(
      renderInOneLanguage({ preferred: 'constructor', projectDefault: 'toString', templates, variables: {} })
    ).toBeNull();
  });
});
