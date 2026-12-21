import type { Group } from 'sendkuy';
import { z } from 'zod/v4';
import { dedupeKey, idempotencyKey } from './dedupe';
import { cursor, limit } from './shapes';
import { defineTool, READ_ONLY, WRITES, WRITES_IDEMPOTENT } from './types';

export const listGroups = defineTool({
  name: 'sendkuy_list_groups',
  title: 'List contact groups',
  description:
    'List the contact groups in SendKuy with how many contacts each holds. Put a group id (grp_...) in the to field of sendkuy_send_message to send to every member; check contact_count first, because every member is charged.',
  scopes: ['groups:read'],
  operations: ['listGroups'],
  annotations: READ_ONLY,
  inputSchema: z.object({ limit, cursor }),
  outputSchema: z.object({
    groups: z.array(
      z.object({ id: z.string(), name: z.string(), contact_count: z.number(), status: z.string() })
    ),
    has_more: z.boolean(),
    next_cursor: z.string().nullable(),
  }),
  async run(client, { limit: size, cursor: startingAfter }) {
    const page = await client.groups.list({
      limit: size,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });

    return {
      groups: page.data.map((group) => ({
        id: group.id,
        name: group.name,
        contact_count: group.contact_count,
        status: group.status,
      })),
      has_more: page.hasMore,
      next_cursor: page.nextCursor,
    };
  },
});

const groupSummary = z.object({
  id: z.string(),
  name: z.string(),
  contact_count: z.number(),
  status: z.string(),
});

function summarizeGroup(group: Group): z.infer<typeof groupSummary> {
  return {
    id: group.id,
    name: group.name,
    contact_count: group.contact_count,
    status: group.status,
  };
}

export const createGroup = defineTool({
  name: 'sendkuy_create_group',
  title: 'Create a contact group',
  description:
    'Create an empty contact group, such as "VIP customers" or "Resellers". Add contacts to it with sendkuy_add_to_group, then send to everyone in it by putting its grp_ id in the to field of sendkuy_send_message. Check sendkuy_list_groups first so you do not create a duplicate.',
  scopes: ['groups:write'],
  operations: ['createGroup'],
  annotations: WRITES,
  inputSchema: z.object({
    name: z.string().min(1).max(255),
    dedupe_key: dedupeKey,
  }),
  outputSchema: z.object({ group: groupSummary }),
  async run(client, { name, dedupe_key }) {
    const group = await client.groups.create(
      { name },
      { idempotencyKey: idempotencyKey('sendkuy_create_group', dedupe_key) }
    );

    return { group: summarizeGroup(group) };
  },
});

export const addToGroup = defineTool({
  name: 'sendkuy_add_to_group',
  title: 'Add contacts to a group',
  description:
    'Add saved contacts to a group by their contact ids (con_...). It does not create contacts: save new people with sendkuy_create_contact first. Contacts already in the group stay as they are, so calling it twice is harmless.',
  scopes: ['groups:write'],
  operations: ['addContactsToGroup'],
  annotations: WRITES_IDEMPOTENT,
  inputSchema: z.object({
    id: z.string().describe('The group id, grp_...'),
    contacts: z.array(z.string()).min(1).max(1000).describe('Contact ids, con_...'),
  }),
  outputSchema: z.object({ group_id: z.string(), added: z.number() }),
  async run(client, { id, contacts }) {
    const result = await client.groups.addContacts(id, { contacts });

    return { group_id: result.id, added: result.added };
  },
});
