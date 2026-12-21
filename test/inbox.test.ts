import { SendKuy } from 'sendkuy';
import { describe, expect, test } from 'vitest';
import { getConversation } from '../src/tools/conversations';
import { fakeFetch, json } from './support';

const conversation = {
  object: 'conversation',
  id: 'cnv_1',
  channel: 'whatsapp',
  status: 'open',
  address: '+6281234567890',
  contact_id: 'con_1',
  unread_count: 2,
  last_message_at: '2026-12-21T09:00:00+07:00',
  created_at: '2026-12-20T09:00:00+07:00',
  updated_at: '2026-12-21T09:00:00+07:00',
};

const message = {
  object: 'conversation_message',
  id: 'cms_1',
  conversation_id: 'cnv_1',
  body: 'Harga paket Pro berapa?',
  created_at: '2026-12-21T09:00:00+07:00',
  updated_at: '2026-12-21T09:00:00+07:00',
};

describe('sendkuy_get_conversation', () => {
  test('reads the conversation and its latest messages in one answer', async () => {
    const { fetch, requests } = fakeFetch(
      json(200, { data: conversation }),
      json(200, { data: [message], meta: { has_more: true, next_cursor: 'cms_1' } })
    );
    const client = new SendKuy('sk_live_test', { fetch });

    const result = await getConversation.run(
      client,
      getConversation.inputSchema.parse({ id: 'cnv_1' })
    );

    expect(requests.map((request) => `${request.method} ${request.url.pathname}`)).toEqual([
      'GET /api/v1/conversations/cnv_1',
      'GET /api/v1/conversations/cnv_1/messages',
    ]);
    expect(result.conversation).toMatchObject({ id: 'cnv_1', unread_count: 2 });
    expect(result.messages).toEqual([
      { id: 'cms_1', body: 'Harga paket Pro berapa?', created_at: '2026-12-21T09:00:00+07:00' },
    ]);
    expect(result.next_cursor).toBe('cms_1');
  });
});
