import {
  AuthenticationError,
  AuthorizationError,
  SendKuy,
  SendKuyError,
  type ClientOptions,
} from 'sendkuy';
import { API_KEY_PAGE } from './tools/result';

export type Access =
  | { mode: 'key'; client: SendKuy; scopes: string[] }
  | { mode: 'unusable'; code: string; message: string };

function unusable(error: unknown): Access {
  if (error instanceof AuthenticationError) {
    return {
      mode: 'unusable',
      code: 'invalid_api_key',
      message: `SendKuy API key is invalid or revoked. Create one at ${API_KEY_PAGE}, set it as SENDKUY_API_KEY and restart the MCP client.`,
    };
  }

  if (error instanceof AuthorizationError && error.code === 'insufficient_scope') {
    return {
      mode: 'unusable',
      code: 'insufficient_scope',
      message: `This key needs the account:read scope. Edit it at ${API_KEY_PAGE} and restart the MCP client.`,
    };
  }

  const detail = (error instanceof Error ? error.message : String(error)).replace(/\.$/, '');
  const requestId =
    error instanceof SendKuyError && error.requestId ? ` (request ${error.requestId})` : '';
  const refused = error instanceof SendKuyError && error.status >= 400 && error.status < 500;

  return refused
    ? {
        mode: 'unusable',
        code: error.code ?? 'key_refused',
        message: `SendKuy refused the key: ${detail}${requestId}. Fix the key at ${API_KEY_PAGE} and restart the MCP client.`,
      }
    : {
        mode: 'unusable',
        code: 'api_unreachable',
        message: `The server could not read the key at start-up: ${detail}${requestId}. Restart the MCP client to try again.`,
      };
}

export async function resolveAccess(
  env: NodeJS.ProcessEnv,
  options: ClientOptions = {}
): Promise<Access> {
  const key = env.SENDKUY_API_KEY?.trim();

  if (!key) {
    return {
      mode: 'unusable',
      code: 'missing_api_key',
      message: `SENDKUY_API_KEY is not set. Create a key at ${API_KEY_PAGE}, set it in this MCP server's environment and restart the MCP client.`,
    };
  }

  const baseUrl = env.SENDKUY_BASE_URL?.trim();

  try {
    const client = new SendKuy(key, { ...(baseUrl ? { baseUrl } : {}), ...options });
    const account = await client.account.get();

    return { mode: 'key', client, scopes: [...account.scopes] };
  } catch (error) {
    return unusable(error);
  }
}
