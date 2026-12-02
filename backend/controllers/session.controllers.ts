import type { Response } from 'express';
import Session from '../models/Session.model.js';
import User from '../models/User.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { getValidatedParams } from '../middlewares/zodValidation.middleware.js';
import type { SessionIdParams } from '../validators/auth.schemas.js';
import type { IAuthRequest } from '../types/index.js';

export const listSessions = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { _id: userId, sessionId } = req.user!;
  const sessions = await Session.find({ user: userId, expiresAt: { $gt: new Date() } })
    .select('browser os deviceType ip lastSeenAt createdAt')
    .sort({ lastSeenAt: -1 })
    .lean();

  res.json({
    success: true,
    data: sessions.map(({ _id, ...session }) => ({
      id: _id.toString(),
      ...session,
      current: _id.toString() === sessionId,
    })),
  });
});

export const revokeSession = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { id } = getValidatedParams<SessionIdParams>(req);
  if (id === req.user!.sessionId) {
    throw new BadRequestError('Use log out to end this session');
  }
  const { deletedCount } = await Session.deleteOne({ _id: id, user: req.user!._id });
  if (!deletedCount) throw new NotFoundError('Session not found');
  res.json({ success: true, message: 'Device signed out' });
});

export const revokeOtherSessions = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const { _id: userId, sessionId } = req.user!;
  const [{ deletedCount }] = await Promise.all([
    Session.deleteMany({ user: userId, _id: { $ne: sessionId } }),
    User.updateOne({ _id: userId }, { $set: { requireSession: true } }),
  ]);
  res.json({ success: true, message: 'Signed out of all other devices', data: { revoked: deletedCount } });
});

export const logout = asyncHandler(async (req: IAuthRequest, res: Response) => {
  await Session.deleteOne({ _id: req.user!.sessionId, user: req.user!._id });
  res.json({ success: true, message: 'Logged out' });
});
