import type { Conversation, ConversationMessage } from 'sendkuy';
import { z } from 'zod/v4';
import { dedupeKey, idempotencyKey } from './dedupe';
import { cursor, limit } from './shapes';
import { defineTool, READ_ONLY, WRITES } from './types';

const conversationSummary = z.object({
  id: z.string(),
  channel: z.string().nullable(),
  status: z.string().nullable(),
  address: z.string().nullable(),
  contact_id: z.string().nullable(),
  unread_count: z.number(),
  last_message_at: z.string().nullable(),
});

const messageSummary = z.object({
  id: z.string(),
  body: z.string().nullable(),
  created_at: z.string(),
});

function summarizeConversation(conversation: Conversation): z.infer<typeof conversationSummary> {
  return {
    id: conversation.id,
    channel: conversation.channel,
    status: conversation.status,
    address: conversation.address,
    contact_id: conversation.contact_id,
    unread_count: conversation.unread_count,
    last_message_at: conversation.last_message_at,
  };
}

function summarizeMessage(message: ConversationMessage): z.infer<typeof messageSummary> {
  return { id: message.id, body: message.body, created_at: message.created_at };
}

const conversationId = z.string().describe('The conversation id, cnv_...');

export const listConversations = defineTool({
  name: 'sendkuy_list_conversations',
  title: 'List inbox conversations',
  description:
    'List conversations in the SendKuy inbox, most recent first, with how many messages each has unread. Use it to find customers who wrote in and still wait for an answer, then read one with sendkuy_get_conversation. Reading does not mark anything as read.',
  scopes: ['inbox:read'],
  operations: ['listConversations'],
  annotations: READ_ONLY,
  inputSchema: z.object({ limit, cursor }),
  outputSchema: z.object({
    conversations: z.array(conversationSummary),
    has_more: z.boolean(),
    next_cursor: z.string().nullable(),
  }),
  async run(client, { limit: size, cursor: startingAfter }) {
    const page = await client.conversations.list({
      limit: size,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });

    return {
      conversations: page.data.map(summarizeConversation),
      has_more: page.hasMore,
      next_cursor: page.nextCursor,
    };
  },
});

export const getConversation = defineTool({
  name: 'sendkuy_get_conversation',
  title: 'Read a conversation',
  description:
    'Read one inbox conversation: who it is with, on which channel, and its latest messages. Pass next_cursor to read older messages. Reading does not mark the conversation as read.',
  scopes: ['inbox:read'],
  operations: ['getConversation', 'listConversationMessages'],
  annotations: READ_ONLY,
  inputSchema: z.object({ id: conversationId, limit, cursor }),
  outputSchema: z.object({
    conversation: conversationSummary,
    messages: z.array(messageSummary),
    has_more: z.boolean(),
    next_cursor: z.string().nullable(),
  }),
  async run(client, { id, limit: size, cursor: startingAfter }) {
    const conversation = await client.conversations.get(id);
    const page = await client.conversations.listMessages(id, {
      limit: size,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });

    return {
      conversation: summarizeConversation(conversation),
      messages: page.data.map(summarizeMessage),
      has_more: page.hasMore,
      next_cursor: page.nextCursor,
    };
  },
});

export const replyConversation = defineTool({
  name: 'sendkuy_reply_conversation',
  title: 'Reply in a conversation',
  description:
    'Send a reply in an inbox conversation. It goes out on the conversation’s own channel and number, the same way a reply from the SendKuy inbox does, and it is charged like any other message. Read the conversation first so the reply answers what the customer asked. Pass dedupe_key so a retried step does not reply twice.',
  scopes: ['inbox:write'],
  operations: ['replyToConversation'],
  annotations: WRITES,
  inputSchema: z.object({
    id: conversationId,
    body: z.string().min(1).describe('The reply text.'),
    dedupe_key: dedupeKey,
  }),
  outputSchema: z.object({ message: messageSummary }),
  async run(client, { id, body, dedupe_key }) {
    const message = await client.conversations.reply(
      id,
      { body },
      { idempotencyKey: idempotencyKey('sendkuy_reply_conversation', dedupe_key) }
    );

    return { message: summarizeMessage(message) };
  },
});
