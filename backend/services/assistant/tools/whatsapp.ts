import { tool } from 'ai';
import { z } from 'zod';
import { DateTime } from 'luxon';
import Employee from '../../../models/Employee.model.js';
import { IST_TIMEZONE } from '../../../utils/timezone.js';
import { chatIdForPhone, chatMessages, lidForPhone, listChats, whatsappConfigured, type WahaMessage } from '../../whatsapp/client.js';
import { sendAssistantWhatsAppSchema } from '../../../validators/whatsapp.schemas.js';
import { checkAgainst, draftForModel, nextDraftIdentity, type Draft } from '../drafts.js';
import { emptyView, summarizeForModel, type ResultView } from '../views.js';
import { searchDirectory } from './directory.js';
import { STAFF_ROLES, type AssistantToolDef, type ToolContext } from './types.js';

const OBJECT_ID = /^[0-9a-f]{24}$/i;

const at = (seconds: number | undefined): string | null =>
  seconds ? DateTime.fromSeconds(seconds, { zone: IST_TIMEZONE }).toFormat('d LLL, HH:mm') : null;

const textOf = (m: Pick<WahaMessage, 'body' | 'hasMedia'> | null | undefined): string | null =>
  m?.body?.trim() || (m?.hasMedia ? '[media]' : null);

const fullName = (e: { firstName?: string; lastName?: string }) => `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim().replace(/\s+/g, ' ');

const whatsappChatsTool: AssistantToolDef = {
  name: 'whatsapp_chats',
  roles: STAFF_ROLES,
  enabled: whatsappConfigured,
  build: () =>
    tool({
      description:
        "List the latest chats on the company's WhatsApp number with each chat's last message. To read one, pass its id to whatsapp_messages.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).optional() }),
      execute: async ({ limit }): Promise<ResultView> => {
        const chats = await listChats(limit ?? 20);
        return {
          kind: 'result',
          title: 'WhatsApp chats',
          columns: [
            { key: 'name', label: 'Chat', kind: 'text' },
            { key: 'lastMessage', label: 'Last message', kind: 'text' },
            { key: 'by', label: 'By', kind: 'text' },
            { key: 'at', label: 'When', kind: 'text' },
          ],
          rows: chats.map((c) => ({
            id: c.id,
            name: c.name || c.id.split('@')[0]!,
            lastMessage: textOf(c.lastMessage),
            by: c.lastMessage ? (c.lastMessage.fromMe ? 'Us' : 'Them') : null,
            at: at(c.lastMessage?.timestamp),
          })),
          defaultView: 'table',
        };
      },
      toModelOutput: ({ output }) => summarizeForModel(output, 50),
    }),
};

const messagesFor = async (employeeId: string | undefined, chatId: string | undefined, limit: number): Promise<{ title: string; messages: WahaMessage[] } | null> => {
  if (chatId) return { title: `WhatsApp · ${chatId.split('@')[0]}`, messages: await chatMessages(chatId, limit) };
  if (!employeeId) return null;
  const employee = await Employee.findById(employeeId).select('firstName lastName phone').lean();
  if (!employee?.phone) return null;
  const title = `WhatsApp · ${fullName(employee)}`;
  const byNumber = await chatMessages(chatIdForPhone(employee.phone), limit);
  if (byNumber.length) return { title, messages: byNumber };
  const lid = await lidForPhone(employee.phone);
  return { title, messages: lid ? await chatMessages(lid, limit) : [] };
};

const whatsappMessagesTool: AssistantToolDef = {
  name: 'whatsapp_messages',
  roles: STAFF_ROLES,
  enabled: whatsappConfigured,
  build: () =>
    tool({
      description:
        "Read recent messages between the company's WhatsApp number and one person or chat. Pass an employee id from find_employee, or a chat id from whatsapp_chats.",
      inputSchema: z.object({
        employeeId: z.string().regex(OBJECT_ID).optional(),
        chatId: z.string().max(200).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      execute: async ({ employeeId, chatId, limit }): Promise<ResultView> => {
        const found = await messagesFor(employeeId, chatId, limit ?? 30);
        if (!found) return emptyView('WhatsApp messages', 'No WhatsApp number for that person');
        const rows = [...found.messages]
          .sort((a, b) => a.timestamp - b.timestamp)
          .map((m) => ({ id: m.id, at: at(m.timestamp), by: m.fromMe ? 'Us' : 'Them', text: textOf(m) }));
        return {
          kind: 'result',
          title: found.title,
          ...(rows.length ? {} : { subtitle: 'No messages yet' }),
          columns: [
            { key: 'at', label: 'When', kind: 'text' },
            { key: 'by', label: 'By', kind: 'text' },
            { key: 'text', label: 'Message', kind: 'text' },
          ],
          rows,
          defaultView: 'table',
        };
      },
      toModelOutput: ({ output }) => summarizeForModel(output, 100),
    }),
};

export interface WhatsAppRecipient { name: string; phone: string }
export interface WhatsAppFields {
  to: WhatsAppRecipient[];
  unresolved: { query: string; candidates: WhatsAppRecipient[] }[];
  body: string;
}

type Resolved = WhatsAppRecipient | { query: string; candidates: WhatsAppRecipient[] };

const resolveRecipient = async (query: string, ctx: ToolContext): Promise<Resolved> => {
  const q = query.trim();
  const digits = q.replace(/\D/g, '');
  if (/^\+?[\d\s-]{10,}$/.test(q)) {
    const local = digits.slice(-10);
    const employee = await Employee.findOne({ phone: local }).select('firstName lastName').lean();
    if (employee) return { name: fullName(employee), phone: local };
    if (ctx.latestUserText.replace(/\D/g, '').includes(digits)) return { name: q, phone: digits };
    return { query: q, candidates: [] };
  }

  const { rows, exact } = await searchDirectory(q);
  const phones = await Employee.find({ _id: { $in: rows.map((r) => r._id) } }).select('phone').lean();
  const phoneOf = new Map(phones.map((p) => [p._id.toString(), p.phone]));
  const withPhone = rows
    .map((r) => ({ name: fullName(r), phone: phoneOf.get(r._id.toString()) ?? '' }))
    .filter((r) => r.phone);
  if (exact && withPhone.length === 1) return withPhone[0]!;
  return { query: q, candidates: withPhone.slice(0, 5) };
};

const draftWhatsAppTool: AssistantToolDef = {
  name: 'draft_whatsapp',
  roles: STAFF_ROLES,
  enabled: whatsappConfigured,
  build: (ctx) =>
    tool({
      description:
        "Draft (or revise) a WhatsApp message from the company's number as an editable block; it is sent only when the user presses Send. Recipients are names, employee IDs or phone numbers, resolved against the company directory; a number outside it is used only if the user typed it.",
      inputSchema: z.object({
        draftId: z.string().max(40).optional().describe('Pass the existing draftId when revising a draft; omit for a new one.'),
        recipientQueries: z.array(z.string().trim().min(1).max(200)).max(20),
        body: z.string().max(4000),
      }),
      execute: async ({ draftId, recipientQueries, body }): Promise<Draft<WhatsAppFields>> => {
        const resolved = await Promise.all(recipientQueries.map((q) => resolveRecipient(q, ctx)));
        const to = [...new Map(resolved.filter((r): r is WhatsAppRecipient => 'phone' in r).map((r) => [r.phone, r])).values()];
        const unresolved = resolved.filter((r): r is Exclude<Resolved, WhatsAppRecipient> => !('phone' in r));
        const fields: WhatsAppFields = { to, unresolved, body };
        const issues = [
          ...checkAgainst(sendAssistantWhatsAppSchema, { to: to.map((r) => r.phone), body }),
          ...unresolved.map((u) => (u.candidates.length ? `Pick who "${u.query}" is` : `No WhatsApp number found for "${u.query}"`)),
        ];
        return { kind: 'draft', draftKind: 'whatsapp', ...nextDraftIdentity(ctx.history, draftId), fields, issues };
      },
      toModelOutput: ({ output }) => ({
        type: 'json' as const,
        value: {
          ...(draftForModel(output).value as Record<string, string | number | string[]>),
          recipients: output.fields.to.map((r) => r.name),
          unresolved: output.fields.unresolved.map((u) => ({ query: u.query, candidates: u.candidates.map((c) => c.name) })),
        },
      }),
    }),
};

export const whatsappTools = [whatsappChatsTool, whatsappMessagesTool, draftWhatsAppTool];
