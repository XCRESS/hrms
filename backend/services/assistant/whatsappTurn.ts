import type { Types } from 'mongoose';
import {
  convertToModelMessages,
  createIdGenerator,
  isStepCount,
  streamText,
  toUIMessageStream,
  validateUIMessages,
  type UIMessage,
} from 'ai';
import AssistantThread, { type IAssistantThread } from '../../models/AssistantThread.model.js';
import AssistantMessage from '../../models/AssistantMessage.model.js';
import { getISTNow } from '../../utils/timezone.js';
import logger from '../../utils/logger.js';
import { loadBranch, saveMessage } from './history.js';
import { assistantModel, assistantProviderOptions } from './model.js';
import { buildInstructions } from './instructions.js';
import { buildToolsFor } from './tools/index.js';
import type { ToolCaller } from './tools/types.js';

const MAX_STEPS = 8;
const MAX_OUTPUT_TOKENS = 1500;
const HISTORY_MESSAGES = 30;
const WHATSAPP_TEXT_LIMIT = 4000;
const generateMessageId = createIdGenerator({ prefix: 'msg', size: 16 });

/** One WhatsApp conversation per user per IST day, so history stays short and each day is its own thread on the web. */
const todaysThread = async (userId: Types.ObjectId): Promise<IAssistantThread> => {
  const startOfDay = getISTNow().startOf('day').toJSDate();
  const existing = await AssistantThread.findOne({ user: userId, channel: 'whatsapp', archived: false, createdAt: { $gte: startOfDay } })
    .sort({ createdAt: -1 })
    .lean();
  if (existing) return existing;
  const title = `WhatsApp · ${getISTNow().toFormat('d LLL')}`;
  return (await AssistantThread.create({ user: userId, channel: 'whatsapp', title })).toObject();
};

const textParts = (message: UIMessage): string =>
  message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('\n')
    .trim();

/** HR Buddy writes Markdown; WhatsApp has its own lighter syntax. */
export const toWhatsAppText = (markdown: string): string =>
  markdown
    .replace(/^Suggestions:.*$/gim, '')
    .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/__(.+?)__/g, '_$1_')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1: $2')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, WHATSAPP_TEXT_LIMIT);

const drain = async (stream: ReadableStream<unknown>): Promise<void> => {
  const reader = stream.getReader();
  while (!(await reader.read()).done) continue;
};

/** Runs one HR Buddy turn for a WhatsApp message. Returns null when the message was already answered (a webhook retry). */
export const runWhatsAppTurn = async (caller: ToolCaller, whatsappMessageId: string, text: string): Promise<string | null> => {
  const thread = await todaysThread(caller.userId);
  const messageId = `wa_${whatsappMessageId}`;
  if (await AssistantMessage.exists({ thread: thread._id, messageId })) return null;

  const history = (await loadBranch(thread._id, thread.headId)).slice(-HISTORY_MESSAGES);
  const userMessage: UIMessage = { id: messageId, role: 'user', parts: [{ type: 'text', text }] };
  const candidate = [...history, userMessage];
  const now = getISTNow();
  const tools = buildToolsFor({ caller, now, threadId: thread._id, history: candidate, latestUserText: text, turnResults: [] });

  // A stored message a tool can no longer read shouldn't block WhatsApp; answer without history instead.
  const messages = await validateUIMessages({ messages: candidate, tools }).catch(() => [userMessage]);
  await saveMessage(thread._id, caller.userId, userMessage, thread.headId);

  const result = streamText({
    model: assistantModel(),
    instructions: buildInstructions(caller, now, 'whatsapp'),
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: isStepCount(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    providerOptions: assistantProviderOptions(caller.role),
  });

  let response: UIMessage | undefined;
  await drain(
    toUIMessageStream({
      stream: result.stream,
      tools,
      originalMessages: messages,
      generateMessageId,
      onError: (error) => {
        logger.error({ err: error, userId: String(caller.userId) }, 'HR Buddy WhatsApp turn failed');
        return 'HR Buddy ran into a problem answering that.';
      },
      onEnd: ({ responseMessage }) => {
        response = responseMessage;
      },
    })
  );

  if (!response) return 'Sorry, I ran into a problem answering that. Please try again.';
  await saveMessage(thread._id, caller.userId, response, messageId);
  return toWhatsAppText(textParts(response)) || 'Done. Open HR Buddy on the web to see the details.';
};
