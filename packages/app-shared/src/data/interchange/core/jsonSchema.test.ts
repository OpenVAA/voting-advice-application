import { describe, expect, it } from 'vitest';
import { interchangeJsonSchema } from './jsonSchema';
import { PROJECT_FORMAT } from '../projectInterchange.schema';
import type { JsonSchema } from './jsonSchema';

const schema = interchangeJsonSchema(PROJECT_FORMAT);

function fieldsOf(collection: string): Record<string, JsonSchema> {
  const { items } = schema.properties![collection] as JsonSchema;
  return (items as JsonSchema).properties as Record<string, JsonSchema>;
}

describe('interchangeJsonSchema', () => {
  it('has every collection with every field, and asks only for the format and its version', () => {
    expect(schema.required).toEqual(['format', 'version']);
    expect(schema.additionalProperties).toBe(false);
    for (const [name, { fields }] of Object.entries(PROJECT_FORMAT.collections))
      expect(Object.keys(fieldsOf(name)), name).toEqual(Object.keys(fields));
  });

  it('names the collection that a reference refers to, in a record too', () => {
    expect(fieldsOf('questions').category.description).toBe('The external_id of a row of question_categories.');
    expect(fieldsOf('elections').constituency_groups.description).toBe('External ids of rows of constituency_groups.');
    const nomination = fieldsOf('candidates').nominations.items as JsonSchema;
    expect((nomination.properties!.organization as JsonSchema).description).toBe(
      'The external_id of a row of organizations.'
    );
  });

  it('keeps limits that matter and leaves out those of the number type', () => {
    expect(fieldsOf('elections').current_round).toEqual({ type: 'integer', minimum: 1 });
    expect(fieldsOf('elections').sort_order).toEqual({ type: 'integer' });
    expect(fieldsOf('elections').custom_data.additionalProperties).toEqual({});
    expect(JSON.stringify(schema)).not.toContain('$ref');
  });
});
