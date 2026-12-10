import Employee from '../../models/Employee.model.js';
import User from '../../models/User.model.js';
import logger from '../../utils/logger.js';
import { getISTNow } from '../../utils/timezone.js';
import NotificationService from '../notificationService.js';
import { runWhatsAppTurn } from '../assistant/whatsappTurn.js';
import { STAFF_ROLES, type ToolCaller } from '../assistant/tools/types.js';
import type { WahaMessagePayload } from '../../validators/whatsapp.schemas.js';
import { localPhone, markSeen, phoneChatIdOf, sendText, startTyping, stopTyping } from './client.js';

const MAX_INPUT_CHARS = 4000;

const isDirectChat = (chatId: string) => chatId.endsWith('@c.us') || chatId.endsWith('@lid') || chatId.endsWith('@s.whatsapp.net');

/** HR Buddy on WhatsApp answers only active HR and admin users, matched by their employee record's phone. */
const callerFor = async (chatId: string): Promise<ToolCaller | null> => {
  const phoneChatId = await phoneChatIdOf(chatId);
  const phone = phoneChatId ? localPhone(phoneChatId) : null;
  if (!phone) return null;
  const employee = await Employee.findOne({ phone, isActive: true }).select('_id').lean();
  if (!employee) return null;
  const user = await User.findOne({ employee: employee._id, isActive: true, role: { $in: STAFF_ROLES } })
    .select('name email role employee')
    .lean();
  if (!user) return null;
  return { userId: user._id, name: user.name, email: user.email, role: user.role, employee: user.employee ?? undefined };
};

const answer = async (message: WahaMessagePayload): Promise<void> => {
  const caller = await callerFor(message.from);
  if (!caller) {
    logger.info({ from: message.from }, 'WhatsApp message from an unknown or non-staff number ignored');
    return;
  }

  const text = message.body?.trim();
  void markSeen(message.from);
  if (!text) {
    await sendText(message.from, 'I can only read text messages for now.');
    return;
  }

  void startTyping(message.from);
  try {
    const reply = await runWhatsAppTurn(caller, message.id, text.slice(0, MAX_INPUT_CHARS));
    if (reply) await sendText(message.from, reply);
  } finally {
    void stopTyping(message.from);
  }
};

const chains = new Map<string, Promise<void>>();

/** Messages from one chat are answered in order; different chats run independently. */
export const handleInboundMessage = (message: WahaMessagePayload): void => {
  if (message.fromMe || !isDirectChat(message.from)) return;
  const previous = chains.get(message.from) ?? Promise.resolve();
  const next = previous
    .then(() => answer(message))
    .catch((err: unknown) => logger.error({ err, from: message.from }, 'WhatsApp inbound message failed'))
    .finally(() => {
      if (chains.get(message.from) === next) chains.delete(message.from);
    });
  chains.set(message.from, next);
};

const ALERT_STATUSES = new Set(['STOPPED', 'FAILED', 'SCAN_QR_CODE', 'PASSKEY_REQUIRED', 'PASSKEY_CONFIRMATION_REQUIRED']);

export const handleSessionStatus = async (status: string, code?: string): Promise<void> => {
  logger.info({ status }, 'WhatsApp session status');
  if (!ALERT_STATUSES.has(status)) return;
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
  const hour = getISTNow().toFormat('yyyyLLddHH');
  await NotificationService.deliver(
    admins.map((a) => a._id),
    'whatsapp_session',
    { status, code },
    { dedupeKey: (userId) => `whatsapp_session:${status}:${hour}:${userId}` }
  );
};
