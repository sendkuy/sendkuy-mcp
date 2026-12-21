import {
  InMemoryTransport,
  LATEST_PROTOCOL_VERSION,
  type JSONRPCMessage,
} from '@modelcontextprotocol/server';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SendKuy } from 'sendkuy';
import { expect, test } from 'vitest';
import { createServer } from '../src/server';
import { ALL_TOOLS } from '../src/tools';
import { CASES, type Case } from './fixtures/cases';
import { fakeFetch, json, noSleep } from './support';

const file = join(import.meta.dirname, '..', 'manifest', 'tool-fixtures.json');
const scopes = [...new Set(ALL_TOOLS.flatMap((tool) => tool.scopes))];

async function call(client: SendKuy, name: string, args: Record<string, unknown>) {
  const [peer, side] = InMemoryTransport.createLinkedPair();
  const server = createServer(ALL_TOOLS, { mode: 'key', client, scopes });
  const replies = new Map<unknown, JSONRPCMessage>();

  peer.onmessage = (message) => {
    if ('id' in message) replies.set(message.id, message);
  };

  await server.connect(side);
  await peer.start();
  await peer.send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: LATEST_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'fixtures', version: '1' },
    },
  });
  await peer.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  await peer.send({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name, arguments: args },
  });

  for (let attempt = 0; attempt < 200 && !replies.has(2); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }

  await server.close();

  return (replies.get(2) as { result: Record<string, unknown> }).result;
}

async function record(entry: Case) {
  const { fetch, requests } = fakeFetch(
    ...entry.replies.map((reply) => json(reply.status, reply.body))
  );
  const client = new SendKuy('sk_live_test', { fetch, sleep: noSleep, maxRetries: 0 });
  const result = await call(client, entry.tool, entry.input);
  const content = result.content as Array<{ text: string }>;

  return {
    tool: entry.tool,
    name: entry.name,
    input: entry.input,
    exchanges: requests.map((request, index) => {
      const key = request.headers.get('idempotency-key');

      return {
        request: {
          method: request.method,
          path: request.url.pathname.replace(/^\/api\/v1/, ''),
          query: Object.fromEntries(request.url.searchParams),
          body: request.body === undefined ? null : JSON.parse(request.body),
          idempotency_key: key !== null && key.startsWith('mcp:') ? key : null,
        },
        response: entry.replies[index],
      };
    }),
    expect:
      result.isError === true
        ? { isError: true, code: (JSON.parse(content[0]!.text) as { code: string }).code }
        : { isError: false, structuredContent: result.structuredContent },
  };
}

test('every tool has a fixture', () => {
  expect(new Set(CASES.map((entry) => entry.tool))).toEqual(
    new Set(ALL_TOOLS.map((tool) => tool.name))
  );
});

test('manifest/tool-fixtures.json matches what the tools do', async () => {
  const cases = [];

  for (const entry of CASES) cases.push(await record(entry));

  for (const entry of cases) {
    expect(entry.exchanges.length, entry.name).toBe(
      CASES.find((c) => c.name === entry.name)!.replies.length
    );
  }

  if (process.env.UPDATE_FIXTURES === '1') {
    writeFileSync(file, `${JSON.stringify({ cases }, null, 2)}\n`);
  }

  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ cases });
});
