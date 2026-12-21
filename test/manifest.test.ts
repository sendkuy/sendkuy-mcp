import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { buildManifest } from '../src/manifest';
import { ALL_TOOLS } from '../src/tools';

const file = join(import.meta.dirname, '..', 'manifest', 'tools.json');

test('manifest/tools.json matches the registry', async () => {
  const manifest = await buildManifest(ALL_TOOLS);

  if (process.env.UPDATE_MANIFEST === '1') {
    writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  }

  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(manifest);
  expect(manifest.tools).toHaveLength(24);
});
