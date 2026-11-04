#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server';
import { resolveAccess } from './startup';
import { ALL_TOOLS } from './tools';

const access = await resolveAccess(process.env);

if (access.mode === 'unusable') {
  process.stderr.write(
    `sendkuy-mcp: ${access.message} Tools are listed, but every call answers with this error.\n`
  );
}

serveStdio(() => createServer(ALL_TOOLS, access));
