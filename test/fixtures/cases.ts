import { failure, item, page, sample } from './sample';

export interface Reply {
  status: number;
  body: unknown;
}

export interface Case {
  tool: string;
  name: string;
  input: Record<string, unknown>;
  replies: Reply[];
}

const ok = (body: unknown, status = 200): Reply => ({ status, body });

const message = sample('Message', { id: 'msg_1', to: '+6281234567890', status: 'sent' });
const contact = sample('Contact', { id: 'con_1', whatsapp: '+6281234567890' });
const group = sample('Group', { id: 'grp_1', name: 'VIP customers', contact_count: 12 });
const campaign = sample('Campaign', { id: 'cmp_1' });
const verification = sample('Verification', { id: 'vrf_1', to: '+6281234567890' });
const webhook = sample('Webhook', { id: 'whk_1' });
const delivery = sample('WebhookDelivery', { id: 'whd_1' });
const conversation = sample('Conversation', { id: 'cnv_1', unread_count: 2 });
const conversationMessage = sample('ConversationMessage', {
  id: 'cms_1',
  conversation_id: 'cnv_1',
  body: 'Harga paket Pro berapa?',
});

export const CASES: Case[] = [
  {
    tool: 'sendkuy_get_account',
    name: 'merges the account and its usage',
    input: {},
    replies: [
      ok(
        item(
          sample('Account', {
            plan: { name: 'Pro', expires_at: '2027-01-01T00:00:00+07:00' },
            credits: { whatsapp: 30, sms: 10, email: 20 },
          })
        )
      ),
      ok(
        item(
          sample('Usage', {
            period: { start: '2026-12-01T00:00:00+07:00', end: '2027-01-01T00:00:00+07:00' },
            usage: { whatsapp: 3, sms: 1, email: 0 },
          })
        )
      ),
    ],
  },
  {
    tool: 'sendkuy_send_message',
    name: 'dedupe_key becomes the Idempotency-Key',
    input: {
      channel: 'whatsapp',
      to: ['+6281234567890'],
      body: 'Checkout API is down',
      dedupe_key: 'incident-4821',
    },
    replies: [ok({ data: [message] }, 201)],
  },
  {
    tool: 'sendkuy_send_message',
    name: 'a key without the scope is refused',
    input: { channel: 'whatsapp', to: ['+6281234567890'], body: 'Hi' },
    replies: [
      ok(failure('insufficient_scope', 'This API key is missing the "messages:write" scope.'), 403),
    ],
  },
  {
    tool: 'sendkuy_send_batch',
    name: 'counts accepted and failed rows',
    input: {
      messages: [
        { channel: 'whatsapp', to: '+6281234567890', body: 'Order 1 shipped' },
        { channel: 'email', to: 'not-an-email', body: 'Order 2 shipped', subject: 'Shipped' },
      ],
    },
    replies: [
      ok({
        data: [
          sample('BatchRow', { index: 0, id: 'msg_1', error: null }),
          sample('BatchRow', {
            index: 1,
            id: null,
            error: sample('BatchRowError', { code: 'validation_failed', param: 'to' }),
          }),
        ],
      }),
    ],
  },
  {
    tool: 'sendkuy_get_messages',
    name: 'a missing id is reported in place',
    input: { ids: ['msg_1', 'msg_2'] },
    replies: [
      ok(item(message)),
      ok(failure('resource_not_found', 'No message matches msg_2.'), 404),
    ],
  },
  {
    tool: 'sendkuy_list_messages',
    name: 'filters by channel',
    input: { channel: 'whatsapp' },
    replies: [ok(page([message], 'msg_1'))],
  },
  {
    tool: 'sendkuy_cancel_message',
    name: 'cancels a queued message',
    input: { id: 'msg_1' },
    replies: [ok(item({ ...message, status: 'cancelled' }))],
  },
  {
    tool: 'sendkuy_send_verification',
    name: 'starts a verification',
    input: { to: '+6281234567890', channels: ['whatsapp', 'sms'] },
    replies: [ok(item(verification), 201)],
  },
  {
    tool: 'sendkuy_check_verification',
    name: 'checks a code',
    input: { id: 'vrf_1', code: '482913' },
    replies: [ok(item({ ...verification, status: 'approved' }))],
  },
  {
    tool: 'sendkuy_check_whatsapp_numbers',
    name: 'checks numbers',
    input: { numbers: ['+6281234567890'] },
    replies: [ok({ data: [sample('WhatsappNumberCheck', { number: '+6281234567890' })] })],
  },
  {
    tool: 'sendkuy_find_contacts',
    name: 'finds a contact by phone',
    input: { phone: '+6281234567890' },
    replies: [ok(item(contact))],
  },
  {
    tool: 'sendkuy_find_contacts',
    name: 'missing contact becomes null',
    input: { phone: '+6281234567899' },
    replies: [ok(failure('resource_not_found', 'No contact matches.'), 404)],
  },
  {
    tool: 'sendkuy_list_templates',
    name: 'lists templates',
    input: {},
    replies: [ok(page([sample('Template', { id: 'tpl_1' })]))],
  },
  {
    tool: 'sendkuy_list_groups',
    name: 'lists groups',
    input: { limit: 5 },
    replies: [ok(page([group]))],
  },
  {
    tool: 'sendkuy_list_campaigns',
    name: 'lists campaigns',
    input: {},
    replies: [ok(page([campaign]))],
  },
  {
    tool: 'sendkuy_start_campaign',
    name: 'starts a campaign',
    input: { id: 'cmp_1' },
    replies: [ok(item(campaign))],
  },
  {
    tool: 'sendkuy_get_campaign',
    name: 'reads a campaign with stats',
    input: { id: 'cmp_1' },
    replies: [ok(item(sample('CampaignWithStats', { id: 'cmp_1' })))],
  },
  {
    tool: 'sendkuy_control_campaign',
    name: 'pauses a campaign',
    input: { id: 'cmp_1', action: 'pause' },
    replies: [ok(item(campaign))],
  },
  {
    tool: 'sendkuy_list_webhook_deliveries',
    name: 'lists every webhook and its deliveries',
    input: {},
    replies: [ok(page([webhook])), ok(page([delivery]))],
  },
  {
    tool: 'sendkuy_list_webhook_deliveries',
    name: 'reads one webhook by id',
    input: { webhook_id: 'whk_1' },
    replies: [ok(item(webhook)), ok(page([delivery]))],
  },
  {
    tool: 'sendkuy_list_conversations',
    name: 'lists inbox conversations',
    input: {},
    replies: [ok(page([conversation], 'cnv_1'))],
  },
  {
    tool: 'sendkuy_get_conversation',
    name: 'reads a conversation and its latest messages',
    input: { id: 'cnv_1', limit: 10 },
    replies: [ok(item(conversation)), ok(page([conversationMessage]))],
  },
  {
    tool: 'sendkuy_reply_conversation',
    name: 'replies with a dedupe_key',
    input: { id: 'cnv_1', body: 'Paket Pro Rp99.000 per bulan.', dedupe_key: 'cnv_1-price' },
    replies: [ok(item(conversationMessage), 201)],
  },
  {
    tool: 'sendkuy_reply_conversation',
    name: 'a reply without credit is refused',
    input: { id: 'cnv_1', body: 'Halo' },
    replies: [ok(failure('insufficient_credits', 'Not enough WhatsApp credit.'), 402)],
  },
  {
    tool: 'sendkuy_create_contact',
    name: 'saves a contact',
    input: { first_name: 'Budi', whatsapp: '+6281234567890', on_existing: 'fill_empty' },
    replies: [ok(item(contact), 201)],
  },
  {
    tool: 'sendkuy_create_contact',
    name: 'a malformed number is refused',
    input: { first_name: 'Budi', whatsapp: '0812' },
    replies: [
      ok(failure('validation_failed', 'The whatsapp number is not valid.', 'whatsapp'), 422),
    ],
  },
  {
    tool: 'sendkuy_update_contact',
    name: 'changes only the fields passed',
    input: { id: 'con_1', last_name: 'Santoso' },
    replies: [ok(item(contact))],
  },
  {
    tool: 'sendkuy_create_group',
    name: 'creates a group',
    input: { name: 'VIP customers' },
    replies: [ok(item(group), 201)],
  },
  {
    tool: 'sendkuy_add_to_group',
    name: 'adds contacts to a group',
    input: { id: 'grp_1', contacts: ['con_1', 'con_2'] },
    replies: [ok(item(sample('GroupMembershipAdded', { id: 'grp_1', added: 2 })))],
  },
];
