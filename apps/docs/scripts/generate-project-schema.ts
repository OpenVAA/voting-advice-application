#!/usr/bin/env tsx
/**
 * Generate the JSON Schema of the project file, which the site serves to AI agents
 */
import { interchangeJsonSchema, PROJECT_FORMAT } from '@openvaa/app-shared';
import * as fs from 'fs/promises';
import * as path from 'path';
import { PROJECT_SCHEMA_FILE } from './docs-scripts.config';
import { isMainModule } from './utils/cli';

/** The published schema. */
export function projectSchema() {
  return { title: 'OpenVAA project file', ...interchangeJsonSchema(PROJECT_FORMAT) };
}

/**
 * Write the schema.
 */
export async function generateProjectSchema(): Promise<void> {
  await fs.mkdir(path.dirname(PROJECT_SCHEMA_FILE), { recursive: true });
  await fs.writeFile(PROJECT_SCHEMA_FILE, `${JSON.stringify(projectSchema(), null, 2)}\n`, 'utf-8');
  console.info(`✓ Project file schema generated: ${PROJECT_SCHEMA_FILE}`);
}

if (isMainModule(import.meta.url)) {
  generateProjectSchema().catch((error) => {
    console.error('Error generating the project file schema:', error);
    process.exit(1);
  });
}
