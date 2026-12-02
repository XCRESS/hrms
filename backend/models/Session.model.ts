import mongoose, { Schema, type Model } from 'mongoose';

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export interface ISession {
  _id: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  browser: string;
  os: string;
  deviceType: DeviceType;
  ip?: string;
  lastSeenAt: Date;
  expiresAt: Date;
  /** Hash of a pre-session JWT this row was created for, so its parallel first requests share one session. */
  legacyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    browser: { type: String, default: 'Unknown browser' },
    os: { type: String, default: 'Unknown OS' },
    deviceType: { type: String, enum: ['desktop', 'mobile', 'tablet', 'unknown'], default: 'unknown' },
    ip: { type: String },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, expires: 0 },
    legacyKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

const Session: Model<ISession> = mongoose.models.Session || mongoose.model<ISession>('Session', sessionSchema);

export default Session;
