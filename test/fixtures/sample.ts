import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Schema = Record<string, unknown>;

const spec = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', '..', 'spec', 'openapi.json'), 'utf8')
) as { components: { schemas: Record<string, Schema> } };

function resolve(schema: Schema): Schema {
  const ref = schema.$ref as string | undefined;

  return ref ? spec.components.schemas[ref.split('/').pop()!]! : schema;
}

function value(raw: Schema): unknown {
  const schema = resolve(raw);

  if (schema.allOf) return Object.assign({}, ...(schema.allOf as Schema[]).map(value));
  if (Array.isArray(schema.examples) && schema.examples.length > 0) return schema.examples[0];
  if ('const' in schema) return schema.const;
  if (Array.isArray(schema.enum)) return schema.enum[0];
  if (schema.oneOf) return value((schema.oneOf as Schema[])[0]!);

  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;

  if (type === 'object' || schema.properties) {
    return Object.fromEntries(
      Object.entries((schema.properties ?? {}) as Record<string, Schema>).map(([key, child]) => [
        key,
        value(child),
      ])
    );
  }
  if (type === 'array') return [];
  if (type === 'integer' || type === 'number') return 0;
  if (type === 'boolean') return false;
  if (type === 'null') return null;

  return 'x';
}

export function sample(name: string, overrides: Record<string, unknown> = {}) {
  return { ...(value({ $ref: `#/components/schemas/${name}` }) as object), ...overrides };
}

export const item = (data: unknown) => ({ data });

export const page = (data: unknown[], nextCursor: string | null = null) => ({
  data,
  meta: { has_more: nextCursor !== null, next_cursor: nextCursor },
});

export const failure = (code: string, message: string, param: string | null = null) => ({
  error: {
    type: 'invalid_request_error',
    code,
    message,
    param,
    doc_url: `https://docs.sendkuy.com/errors#${code}`,
  },
});
