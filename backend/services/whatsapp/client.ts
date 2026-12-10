import { ServiceUnavailableError } from '../../utils/errors.js';
import logger from '../../utils/logger.js';

export const whatsappConfigured = (): boolean => Boolean(process.env.WAHA_URL);
export const wahaSession = (): string => process.env.WAHA_SESSION || 'default';
const countryCode = (): string => process.env.WHATSAPP_COUNTRY_CODE || '91';

export class WahaError extends Error {
  constructor(
    readonly status: number,
    detail: string
  ) {
    super(`WAHA responded ${status}: ${detail}`);
    this.name = 'WahaError';
  }
}

async function waha<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const base = process.env.WAHA_URL?.replace(/\/+$/, '');
  if (!base) throw new ServiceUnavailableError('WhatsApp is not connected');
  const apiKey = process.env.WAHA_API_KEY;
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-Api-Key': apiKey } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new WahaError(res.status, (await res.text().catch(() => '')).slice(0, 300));
  const type = res.headers.get('content-type') ?? '';
  return (type.includes('json') ? await res.json() : undefined) as T;
}

const digitsOf = (value: string): string => value.replace(/\D/g, '');

/** Employee.phone is 10 local digits; WhatsApp ids carry the country code. */
export const chatIdForPhone = (phone: string): string => {
  const digits = digitsOf(phone);
  return `${digits.length === 10 ? countryCode() + digits : digits}@c.us`;
};

export const localPhone = (chatId: string): string | null => {
  const digits = digitsOf(chatId.split('@')[0]?.split(':')[0] ?? '');
  const cc = countryCode();
  if (digits.length === 10) return digits;
  if (digits.length === cc.length + 10 && digits.startsWith(cc)) return digits.slice(cc.length);
  return null;
};

const lidToPhone = new Map<string, string | null>();

/** WhatsApp increasingly sends `@lid` ids that hide the number; WAHA maps them back when it knows the contact. */
export const phoneChatIdOf = async (chatId: string): Promise<string | null> => {
  if (chatId.endsWith('@c.us') || chatId.endsWith('@s.whatsapp.net')) return chatId;
  if (!chatId.endsWith('@lid')) return null;
  const cached = lidToPhone.get(chatId);
  if (cached !== undefined) return cached;
  const { pn } = await waha<{ pn: string | null }>('GET', `/api/${wahaSession()}/lids/${encodeURIComponent(chatId)}`);
  if (pn) lidToPhone.set(chatId, pn);
  return pn;
};

export const lidForPhone = async (phone: string): Promise<string | null> => {
  const digits = chatIdForPhone(phone).split('@')[0]!;
  const { lid } = await waha<{ lid: string | null }>('GET', `/api/${wahaSession()}/lids/pn/${digits}`);
  return lid;
};

export interface WahaMessage {
  id: string;
  timestamp: number;
  from: string;
  fromMe: boolean;
  body?: string | null;
  hasMedia?: boolean;
}

export interface WahaChatOverview {
  id: string;
  name?: string | null;
  lastMessage?: WahaMessage | null;
}

export const listChats = (limit: number): Promise<WahaChatOverview[]> =>
  waha('GET', `/api/${wahaSession()}/chats/overview?limit=${limit}&offset=0`);

export const chatMessages = (chatId: string, limit: number): Promise<WahaMessage[]> =>
  waha('GET', `/api/${wahaSession()}/chats/${encodeURIComponent(chatId)}/messages?limit=${limit}&downloadMedia=false`);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Bursts of sends from one number are the main ban trigger, so every outbound message goes through one paced queue.
const SEND_GAP_MS = 1500;
let sendQueue: Promise<unknown> = Promise.resolve();

export const sendText = (chatId: string, text: string): Promise<void> => {
  const run = sendQueue.then(async () => {
    try {
      await waha('POST', '/api/sendText', { session: wahaSession(), chatId, text });
    } finally {
      await sleep(SEND_GAP_MS + Math.random() * 1000);
    }
  });
  sendQueue = run.catch(() => undefined);
  return run;
};

const bestEffort = (what: string, call: Promise<unknown>) =>
  call.catch((err: unknown) => logger.debug({ err }, `WhatsApp ${what} failed`));

export const markSeen = (chatId: string) => bestEffort('sendSeen', waha('POST', '/api/sendSeen', { session: wahaSession(), chatId }));
export const startTyping = (chatId: string) => bestEffort('startTyping', waha('POST', '/api/startTyping', { session: wahaSession(), chatId }));
export const stopTyping = (chatId: string) => bestEffort('stopTyping', waha('POST', '/api/stopTyping', { session: wahaSession(), chatId }));
