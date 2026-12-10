import type { Request, Response } from 'express';
import type { IAuthRequest } from '../types/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { formatResponse } from '../utils/response.js';
import { AuthenticationError } from '../utils/errors.js';
import logger from '../utils/logger.js';
import { chatIdForPhone, sendText, wahaSession } from '../services/whatsapp/client.js';
import { handleInboundMessage, handleSessionStatus } from '../services/whatsapp/inbound.js';
import type { SendAssistantWhatsAppInput, WahaEventInput } from '../validators/whatsapp.schemas.js';

/** Acknowledges at once: WAHA retries slow webhooks, and an HR Buddy turn can take a while. */
export const whatsappWebhook = asyncHandler(async (req: Request, res: Response) => {
  const event = req.body as WahaEventInput;
  res.status(200).json(formatResponse(true, 'Received'));
  if (event.session !== wahaSession()) return;

  if (event.event === 'message') {
    handleInboundMessage(event.payload);
  } else {
    handleSessionStatus(event.payload.status, event.payload.data?.code).catch((err: unknown) =>
      logger.error({ err }, 'WhatsApp session alert failed')
    );
  }
});

export const sendAssistantWhatsApp = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const user = req.user;
  if (!user) throw new AuthenticationError();
  const { to, body } = req.body as SendAssistantWhatsAppInput;

  const sent: string[] = [];
  const failed: { phone: string; message: string }[] = [];
  for (const phone of [...new Set(to)]) {
    try {
      await sendText(chatIdForPhone(phone), body);
      sent.push(phone);
    } catch (err) {
      logger.error({ err, userId: String(user._id) }, 'HR Buddy WhatsApp send failed');
      failed.push({ phone, message: err instanceof Error ? err.message : 'Could not send' });
    }
  }

  const ok = sent.length > 0;
  res.status(ok ? 200 : 502).json(
    formatResponse(ok, ok ? `Sent to ${sent.length} recipient(s)` : 'The message could not be sent', { sent, failed }, ok ? null : { failed })
  );
});
