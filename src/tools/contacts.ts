import {
  SendKuyError,
  type Contact,
  type CreateContactParams,
  type UpdateContactParams,
} from 'sendkuy';
import { z } from 'zod/v4';
import { dedupeKey, idempotencyKey } from './dedupe';
import { defineTool, READ_ONLY, WRITES } from './types';

const contactSummary = z.object({
  id: z.string(),
  external_id: z.string().nullable(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  whatsapp: z.string().nullable(),
  sms: z.string().nullable(),
  email: z.string().nullable(),
  group_ids: z.array(z.string()),
  status: z.string(),
  attributes: z.record(z.string(), z.unknown()),
});

function summarize(contact: Contact): z.infer<typeof contactSummary> {
  return {
    id: contact.id,
    external_id: contact.external_id,
    first_name: contact.first_name,
    last_name: contact.last_name,
    whatsapp: contact.whatsapp,
    sms: contact.sms,
    email: contact.email,
    group_ids: contact.group_ids,
    status: contact.status,
    attributes: contact.attributes as Record<string, unknown>,
  };
}

export const findContacts = defineTool({
  name: 'sendkuy_find_contacts',
  title: 'Find a contact',
  description:
    'Find one saved contact by phone number (E.164) or by external_id, the id your own system gave the customer. Returns contact: null when nobody matches. Use the contact id (con_...) as a recipient in sendkuy_send_message.',
  scopes: ['contacts:read'],
  operations: ['lookupContact'],
  annotations: READ_ONLY,
  inputSchema: z.object({
    phone: z.string().optional().describe('E.164 phone number with the leading +.'),
    external_id: z.string().optional(),
  }),
  outputSchema: z.object({ contact: contactSummary.nullable() }),
  async run(client, { phone, external_id }) {
    if ((phone === undefined) === (external_id === undefined)) {
      throw new Error('Pass exactly one of phone or external_id.');
    }

    try {
      const contact = await client.contacts.lookup(
        phone !== undefined ? { phone } : { external_id: external_id! }
      );

      return { contact: summarize(contact) };
    } catch (error) {
      if (error instanceof SendKuyError && error.status === 404) return { contact: null };

      throw error;
    }
  },
});

const contactFields = {
  first_name: z.string().max(255).optional(),
  last_name: z.string().max(255).optional(),
  whatsapp: z.string().optional().describe('WhatsApp number, E.164 with the leading +.'),
  sms: z.string().optional().describe('SMS number, E.164 with the leading +.'),
  email: z.email().optional(),
  external_id: z
    .string()
    .max(191)
    .optional()
    .describe('The id your own system gives this customer, to find the contact again later.'),
  group_ids: z
    .array(z.string())
    .optional()
    .describe('Group ids (grp_...) the contact should belong to.'),
  attributes: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Custom fields, keyed by the attribute keys defined in SendKuy.'),
};

export const createContact = defineTool({
  name: 'sendkuy_create_contact',
  title: 'Save a contact',
  description:
    'Save a new contact with at least one of whatsapp, sms or email. When a contact with the same number or email already exists, on_existing decides what happens: update overwrites its fields, fill_empty only fills fields that are empty, skip leaves it as it is. Pass dedupe_key so a retried step does not save twice.',
  scopes: ['contacts:write'],
  operations: ['createContact'],
  annotations: WRITES,
  inputSchema: z.object({
    ...contactFields,
    on_existing: z
      .enum(['update', 'fill_empty', 'skip'])
      .optional()
      .describe('What to do when the contact already exists.'),
    dedupe_key: dedupeKey,
  }),
  outputSchema: z.object({ contact: contactSummary }),
  async run(client, { dedupe_key, ...params }) {
    const contact = await client.contacts.create(params as CreateContactParams, {
      idempotencyKey: idempotencyKey('sendkuy_create_contact', dedupe_key),
    });

    return { contact: summarize(contact) };
  },
});

export const updateContact = defineTool({
  name: 'sendkuy_update_contact',
  title: 'Update a contact',
  description:
    "Change fields of a saved contact. Only the fields you pass change. group_ids replaces the contact's groups; to add a contact to one group without touching the others, use sendkuy_add_to_group. Find the contact id (con_...) with sendkuy_find_contacts first.",
  scopes: ['contacts:write'],
  operations: ['updateContact'],
  annotations: WRITES,
  inputSchema: z.object({
    id: z.string().describe('The contact id, con_...'),
    ...contactFields,
    status: z.enum(['active', 'inactive']).optional(),
    dedupe_key: dedupeKey,
  }),
  outputSchema: z.object({ contact: contactSummary }),
  async run(client, { id, dedupe_key, ...params }) {
    const contact = await client.contacts.update(id, params as UpdateContactParams, {
      idempotencyKey: idempotencyKey('sendkuy_update_contact', dedupe_key),
    });

    return { contact: summarize(contact) };
  },
});
