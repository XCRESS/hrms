import type { Response } from 'express';
import Session from '../models/Session.model.js';
import User from '../models/User.model.js';
import { browserScope, revokeSessions } from '../services/sessionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { getValidatedParams } from '../middlewares/zodValidation.middleware.js';
import type { SessionIdParams } from '../validators/auth.schemas.js';
import type { IAuthRequest } from '../types/index.js';

/** One row per browser: re-logins from the same browser share a deviceId and are shown as a single device. */
export const listSessions = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { _id: userId, sessionId } = req.user!;
  const sessions = await Session.find({ user: userId, expiresAt: { $gt: new Date() }, revokedAt: { $exists: false } })
    .select('browser os deviceType ip lastSeenAt createdAt deviceId')
    .sort({ lastSeenAt: -1 })
    .lean();

  const devices = new Map<string, (typeof sessions)[number] & { current: boolean }>();
  for (const session of sessions) {
    const key = session.deviceId ?? session._id.toString();
    const current = session._id.toString() === sessionId;
    const seen = devices.get(key);
    if (!seen) devices.set(key, { ...session, current });
    else if (current) devices.set(key, { ...session, lastSeenAt: seen.lastSeenAt, current });
  }

  res.json({
    success: true,
    data: [...devices.values()].map(({ _id, deviceId: _deviceId, ...device }) => ({ id: _id.toString(), ...device })),
  });
});

export const revokeSession = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { id } = getValidatedParams<SessionIdParams>(req);
  const { _id: userId, sessionId } = req.user!;
  const [target, mine] = await Promise.all([browserScope(userId, id), browserScope(userId, sessionId!)]);
  if (!target) throw new NotFoundError('Session not found');
  if (JSON.stringify(target) === JSON.stringify(mine)) {
    throw new BadRequestError('Use log out to end this session');
  }
  const { modifiedCount } = await revokeSessions(target);
  if (!modifiedCount) throw new NotFoundError('Session not found');
  res.json({ success: true, message: 'Device signed out' });
});

export const revokeOtherSessions = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { _id: userId, sessionId } = req.user!;
  const current = await Session.findById(sessionId).select('deviceId').lean();
  const others: Record<string, unknown> = { user: userId, _id: { $ne: sessionId } };
  if (current?.deviceId) others.deviceId = { $ne: current.deviceId };
  const [{ modifiedCount }] = await Promise.all([
    revokeSessions(others),
    User.updateOne({ _id: userId }, { $set: { requireSession: true } }),
  ]);
  res.json({ success: true, message: 'Signed out of all other devices', data: { revoked: modifiedCount } });
});

/** Ends every session of this browser: its tabs share one token, so none of the others is still in use here. */
export const logout = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const scope = await browserScope(req.user!._id, req.user!.sessionId!);
  if (scope) await revokeSessions(scope);
  res.json({ success: true, message: 'Logged out' });
});
