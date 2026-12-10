import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { validateBody } from '../middlewares/zodValidation.middleware.js';
import { AuthenticationError, BadRequestError, ServiceUnavailableError } from '../utils/errors.js';
import { whatsappWebhook } from '../controllers/whatsapp.controllers.js';
import { wahaEventSchema } from '../validators/whatsapp.schemas.js';

/** WAHA signs the raw body (HMAC-SHA512, hex) with WHATSAPP_HOOK_HMAC_KEY; we verify against WAHA_WEBHOOK_SECRET. */
const verifyWahaSignature = (req: Request, _res: Response, next: NextFunction): void => {
  const secret = process.env.WAHA_WEBHOOK_SECRET;
  if (!secret) throw new ServiceUnavailableError('WhatsApp webhook is not configured');
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const given = Buffer.from(req.header('x-webhook-hmac') ?? '', 'utf8');
  const expected = Buffer.from(createHmac('sha512', secret).update(raw).digest('hex'), 'utf8');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new AuthenticationError('Invalid webhook signature');
  try {
    req.body = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new BadRequestError('Webhook body is not JSON');
  }
  next();
};

const router: Router = Router();

router.post('/webhook', express.raw({ type: '*/*', limit: '1mb' }), verifyWahaSignature, validateBody(wahaEventSchema), whatsappWebhook);

export default router;
