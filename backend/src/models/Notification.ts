import mongoose, { Schema, type Document } from "mongoose";

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  body: string;
  type: string;
  readAt?: Date | null;
  link?: string | null;
  /** Makes a generated notification idempotent, e.g. "PRE_SHIFT:2026-12-21". */
  dedupeKey?: string | null;
  emailedAt?: Date | null;
  emailAttempts?: number;
  whatsappAt?: Date | null;
  whatsappAttempts?: number;
}

const schema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, maxlength: 120 },
    body: { type: String, required: true, maxlength: 500 },
    type: { type: String, required: true },
    readAt: { type: Date, default: null },
    link: { type: String, default: null },
    dedupeKey: { type: String, default: undefined },
    emailedAt: { type: Date, default: null },
    emailAttempts: { type: Number, default: 0 },
    whatsappAt: { type: Date, default: null },
    whatsappAttempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

schema.index({ userId: 1, createdAt: -1 });
schema.index({ userId: 1, readAt: 1 });
schema.index({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } });

export default mongoose.model<INotification>("Notification", schema);
