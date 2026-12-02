import mongoose, { Schema, type Model } from 'mongoose';

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export interface ISession {
  _id: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  browser: string;
  os: string;
  deviceType: DeviceType;
  ip?: string;
  /** Random id the browser keeps across logins, so signing in again replaces that browser's old session. */
  deviceId?: string;
  lastSeenAt: Date;
  expiresAt: Date;
  /** Hash of a pre-session JWT this row was created for, so its parallel first requests share one session. */
  legacyKey?: string;
  /** Kept as a tombstone rather than deleted, so a revoked pre-session token cannot re-adopt a fresh session. */
  revokedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    browser: { type: String, default: 'Unknown browser' },
    os: { type: String, default: 'Unknown OS' },
    deviceType: { type: String, enum: ['desktop', 'mobile', 'tablet', 'unknown'], default: 'unknown' },
    ip: { type: String },
    deviceId: { type: String },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, expires: 0 },
    legacyKey: { type: String, unique: true, sparse: true },
    revokedAt: { type: Date },
  },
  { timestamps: true }
);

sessionSchema.index({ user: 1, deviceId: 1 });

const Session: Model<ISession> = mongoose.models.Session || mongoose.model<ISession>('Session', sessionSchema);

export default Session;
