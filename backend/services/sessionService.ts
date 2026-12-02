import { createHash } from 'node:crypto';
import type { Request } from 'express';
import mongoose from 'mongoose';
import Session, { type ISession } from '../models/Session.model.js';
import { parseUserAgent } from '../utils/userAgent.js';
import logger from '../utils/logger.js';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const LAST_SEEN_RESOLUTION_MS = 5 * 60 * 1000;

const deviceFields = (req: Request) => ({
  ...parseUserAgent(req.headers['user-agent']),
  ip: req.ip,
  lastSeenAt: new Date(),
});

export async function startSession(userId: mongoose.Types.ObjectId | string, req: Request): Promise<string> {
  const session = await Session.create({
    user: userId,
    ...deviceFields(req),
    expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
  });
  return session._id.toString();
}

/** Gives a token issued before sessions existed a session of its own, ending when the token does. */
export async function adoptLegacyToken(
  userId: string,
  token: string,
  exp: number | undefined,
  req: Request
): Promise<Pick<ISession, '_id' | 'expiresAt'>> {
  const legacyKey = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date((exp ?? Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS) * 1000);
  const upsert = () =>
    Session.findOneAndUpdate(
      { legacyKey },
      { $setOnInsert: { user: userId, legacyKey, expiresAt, ...deviceFields(req) } },
      { upsert: true, new: true, projection: { _id: 1, expiresAt: 1 } }
    ).lean<Pick<ISession, '_id' | 'expiresAt'>>();
  try {
    return (await upsert())!;
  } catch (err) {
    // Two parallel first requests race on the unique index; the loser reads the winner's row.
    if ((err as { code?: number }).code !== 11000) throw err;
    return (await upsert())!;
  }
}

export function touchSession(session: Pick<ISession, '_id' | 'lastSeenAt'>, req: Request): void {
  if (Date.now() - session.lastSeenAt.getTime() < LAST_SEEN_RESOLUTION_MS) return;
  Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date(), ip: req.ip } }).catch((err: unknown) =>
    logger.warn({ err }, 'Failed to update session lastSeenAt')
  );
}

export const endAllSessions = (userId: mongoose.Types.ObjectId | string) => Session.deleteMany({ user: userId });
