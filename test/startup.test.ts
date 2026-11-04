import { describe, expect, test } from 'vitest';
import { resolveAccess } from '../src/startup';
import { account, apiError, fakeFetch, json, noSleep } from './support';

const env = { SENDKUY_API_KEY: 'sk_live_test' };

describe('resolveAccess', () => {
  test('without SENDKUY_API_KEY it starts unusable and never calls the API', async () => {
    const { fetch, requests } = fakeFetch();

    const access = await resolveAccess({ SENDKUY_API_KEY: '  ' }, { fetch });

    expect(access).toMatchObject({ mode: 'unusable', code: 'missing_api_key' });
    expect(access.mode === 'unusable' && access.message).toContain(
      'https://app.sendkuy.com/user/api'
    );
    expect(requests).toHaveLength(0);
  });

  test('a 401 keeps the server up with a message about the key', async () => {
    const { fetch } = fakeFetch(
      json(401, apiError(401, 'authentication_error', 'invalid_api_key', 'Invalid key.'))
    );

    const access = await resolveAccess(env, { fetch, sleep: noSleep });

    expect(access).toMatchObject({ mode: 'unusable', code: 'invalid_api_key' });
    expect(access.mode === 'unusable' && access.message).toMatch(/invalid or revoked/i);
  });

  test('a 403 insufficient_scope keeps the server up and names account:read', async () => {
    const { fetch } = fakeFetch(
      json(403, apiError(403, 'authorization_error', 'insufficient_scope', 'Missing scope.'))
    );

    const access = await resolveAccess(env, { fetch, sleep: noSleep });

    expect(access).toMatchObject({ mode: 'unusable', code: 'insufficient_scope' });
    expect(access.mode === 'unusable' && access.message).toMatch(/account:read/);
  });

  test('a network failure keeps the server up and asks for a restart', async () => {
    const { fetch } = fakeFetch(
      new TypeError('fetch failed'),
      new TypeError('fetch failed'),
      new TypeError('fetch failed')
    );

    const access = await resolveAccess(env, { fetch, sleep: noSleep });

    expect(access).toMatchObject({ mode: 'unusable', code: 'api_unreachable' });
    expect(access.mode === 'unusable' && access.message).toMatch(/restart/i);
  });

  test('with a key it reads the scopes', async () => {
    const { fetch, requests } = fakeFetch(json(200, account(['account:read', 'messages:read'])));

    const access = await resolveAccess(env, { fetch });

    expect(access).toMatchObject({ mode: 'key', scopes: ['account:read', 'messages:read'] });
    expect(requests[0]!.headers.get('authorization')).toBe('Bearer sk_live_test');
  });
});
