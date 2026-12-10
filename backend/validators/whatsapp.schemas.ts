import { z } from 'zod';

export const whatsappNumberSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,15}$/, 'Enter a valid phone number'));

export const sendAssistantWhatsAppSchema = z.object({
  to: z.array(whatsappNumberSchema).min(1, 'Add at least one recipient').max(20),
  body: z.string().trim().min(1, 'Write the message').max(4000),
});

export type SendAssistantWhatsAppInput = z.infer<typeof sendAssistantWhatsAppSchema>;

const messagePayloadSchema = z.object({
  id: z.string().max(300),
  from: z.string().max(200),
  fromMe: z.boolean(),
  body: z.string().max(65_536).nullish(),
  hasMedia: z.boolean().optional(),
});

export type WahaMessagePayload = z.infer<typeof messagePayloadSchema>;

export const wahaEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('message'), session: z.string().max(100), payload: messagePayloadSchema }),
  z.object({
    event: z.literal('session.status'),
    session: z.string().max(100),
    payload: z.object({ status: z.string().max(60), data: z.object({ code: z.string().max(20).optional() }).nullish() }),
  }),
]);

export type WahaEventInput = z.infer<typeof wahaEventSchema>;
