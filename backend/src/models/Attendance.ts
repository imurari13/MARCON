import mongoose, { Schema, type Document } from "mongoose";

export interface IAttendance extends Document {
  userId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  checkIn: Date;
  checkOut?: Date | null;
  /** Minutes past the shift start plus grace. Late check-in is allowed, but needs a reason. */
  lateMinutes: number;
  /** The shift length this day is measured against, saved at check-in. Missing on records from before flexible hours. */
  assignedMinutes?: number | null;
  lateReason?: string | null;
  /** Set when someone left before their shift ended with assigned hours missing. */
  earlyCheckoutReason?: string | null;
}

const schema = new Schema<IAttendance>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true },
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, default: null },
    lateMinutes: { type: Number, default: 0, min: 0 },
    assignedMinutes: { type: Number, default: null, min: 0 },
    lateReason: { type: String, trim: true, maxlength: 500, default: null },
    earlyCheckoutReason: { type: String, trim: true, maxlength: 500, default: null },
  },
  { timestamps: true }
);
schema.index({ userId: 1, date: 1 }, { unique: true });
schema.index({ organizationId: 1, date: 1 });

export default mongoose.model<IAttendance>("Attendance", schema);
