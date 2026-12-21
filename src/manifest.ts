import {
  InMemoryTransport,
  LATEST_PROTOCOL_VERSION,
  type JSONRPCMessage,
} from '@modelcontextprotocol/server';
import { createServer } from './server';
import type { ToolDef } from './tools/types';
import { VERSION } from './version';

export interface ManifestTool {
  name: string;
  title: string;
  description: string;
  scopes: string[];
  annotations: Record<string, unknown>;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

export interface ToolManifest {
  version: string;
  tools: ManifestTool[];
}

async function listTools(tools: readonly ToolDef[]): Promise<Array<Record<string, unknown>>> {
  const [client, side] = InMemoryTransport.createLinkedPair();
  const server = createServer(tools, { mode: 'unusable', code: 'manifest', message: 'manifest' });
  const replies = new Map<unknown, JSONRPCMessage>();

  client.onmessage = (message) => {
    if ('id' in message) replies.set(message.id, message);
  };

  await server.connect(side);
  await client.start();
  await client.send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: LATEST_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'manifest', version: VERSION },
    },
  });
  await client.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });

  for (let attempt = 0; attempt < 100 && !replies.has(2); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  await server.close();

  const reply = replies.get(2) as { result?: { tools?: Array<Record<string, unknown>> } };

  if (!reply?.result?.tools) throw new Error('tools/list did not answer');

  return reply.result.tools;
}

export async function buildManifest(tools: readonly ToolDef[]): Promise<ToolManifest> {
  const listed = await listTools(tools);
  const scopes = new Map<string, string[]>(tools.map((tool) => [tool.name, [...tool.scopes]]));

  return {
    version: VERSION,
    tools: listed.map((tool) => ({
      name: tool.name as string,
      title: tool.title as string,
      description: tool.description as string,
      scopes: scopes.get(tool.name as string) ?? [],
      annotations: tool.annotations as Record<string, unknown>,
      inputSchema: tool.inputSchema as Record<string, unknown>,
      outputSchema: tool.outputSchema as Record<string, unknown>,
    })),
  };
}
