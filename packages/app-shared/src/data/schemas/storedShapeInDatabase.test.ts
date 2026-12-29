import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { StoredCustomizationSchema } from './storedCustomization.schema';
import { StoredSettingsSchema } from './storedSettings.schema';
import { StoredVideoContentSchema, StoredVideoFieldSchema, StoredVideoLocaleMapSchema } from './storedVideo.schema';

const SQL_FILE = '../../../../../apps/supabase/supabase/schema/311-stored-shape-schemas.sql';

describe('the shape of app_settings in the database', () => {
  it('is generated from the schemas the app reads the row with: run `yarn workspace @openvaa/app-shared generate:stored-shape` after changing one', async () => {
    const functions = [
      schemaFunction('stored_settings_schema', 'StoredSettingsSchema', StoredSettingsSchema),
      schemaFunction('stored_customization_schema', 'StoredCustomizationSchema', StoredCustomizationSchema)
    ];
    await expect([HEADER, ...functions].join('\n')).toMatchFileSnapshot(SQL_FILE);
  });
});

const HEADER = `-- The JSON Schemas of the \`settings\` and \`customization\` columns of \`public.app_settings\`
--
-- Generated from the schemas in packages/app-shared/src/data/schemas by \`yarn workspace @openvaa/app-shared generate:stored-shape\`; never edit it by hand. 312-app-settings-shape.sql holds every write to them.
--------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
`;

/**
 * The SQL of a function that returns a schema as JSON Schema.
 *
 * It describes the value a writer gives (\`io: 'input'\`), in which a member the reader tolerates and drops is still wrong. A rule zod holds as code (a font's faces, a theme's contrast) has no JSON Schema and stays with the app.
 *
 * @throws When a member would accept any value, which a schema zod can not describe (`z.unknown()`) gives.
 */
function schemaFunction(name: string, source: string, schema: z.ZodType): string {
  const jsonSchema = z.toJSONSchema(schema, { io: 'input', reused: 'ref', override: describeOpenMembers });
  const open = openMembers(jsonSchema);
  if (open.length) throw new Error(`${source} describes no shape for ${open.join(', ')}`);
  return `-- ${name}: \`${source}\`
CREATE OR REPLACE FUNCTION private.${name} () RETURNS json LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $schema$
SELECT $json$${linePerMember(jsonSchema)}$json$::json;
$schema$;

REVOKE
EXECUTE ON FUNCTION private.${name} ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
`;
}

/**
 * Give the two members declared as `z.unknown()` a shape: a video field takes one video or one per locale, and the retired `headerStyle` is no member at all.
 */
function describeOpenMembers({ zodSchema, jsonSchema }: OverrideContext): void {
  if (zodSchema === (StoredVideoFieldSchema as unknown)) {
    const { $schema: _, ...video } = z.toJSONSchema(z.union([StoredVideoContentSchema, StoredVideoLocaleMapSchema]), {
      io: 'input'
    });
    Object.assign(jsonSchema, video);
  }
  delete jsonSchema.properties?.headerStyle;
}

type OverrideContext = Parameters<NonNullable<z.core.ToJSONSchemaParams['override']>>[0];

/**
 * The path of every member, or shared definition, whose schema is `{}`, at any depth.
 */
function openMembers(schema: unknown, path: Array<string> = []): Array<string> {
  if (typeof schema !== 'object' || schema === null) return [];
  return Object.entries(schema).flatMap(([key, value]) => {
    const memberPath = [...path, key];
    const isOpen = ['properties', '$defs'].includes(path.at(-1) ?? '') && JSON.stringify(value) === '{}';
    return isOpen ? [memberPath.join('.')] : openMembers(value, memberPath);
  });
}

/**
 * JSON with one line for each member of `properties` and `$defs`, so that a diff names the setting that changed.
 */
function linePerMember({ properties, $defs, ...rest }: z.core.JSONSchema.JSONSchema): string {
  const lines = membersOf(rest, 2);
  if (properties) lines.push(`  "properties": {\n${membersOf(properties, 4).join(',\n')}\n  }`);
  if ($defs) lines.push(`  "$defs": {\n${membersOf($defs, 4).join(',\n')}\n  }`);
  return `{\n${lines.join(',\n')}\n}`;
}

function membersOf(value: object, indent: number): Array<string> {
  return Object.entries(value).map(
    ([key, member]) => `${' '.repeat(indent)}${JSON.stringify(key)}: ${JSON.stringify(member)}`
  );
}
