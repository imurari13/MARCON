import mongoose, { Schema, type Document } from "mongoose";

export interface IMeeting extends Document {
  title: string;
  description?: string;
  hostId: mongoose.Types.ObjectId;
  startsAt: Date;
  durationMinutes: number;
  audience: "ALL" | "INVITED";
  invitees: mongoose.Types.ObjectId[];
  /** Unguessable id of the video room. */
  roomId: string;
  status: "SCHEDULED" | "CANCELLED";
}

const schema = new Schema<IMeeting>({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  hostId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  startsAt: { type: Date, required: true },
  durationMinutes: { type: Number, default: 30, min: 5, max: 600 },
  audience: { type: String, enum: ["ALL", "INVITED"], default: "INVITED" },
  invitees: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
  roomId: { type: String, required: true, unique: true },
  status: { type: String, enum: ["SCHEDULED", "CANCELLED"], default: "SCHEDULED" },
}, { timestamps: true });

schema.index({ organizationId: 1, startsAt: 1 });
schema.index({ invitees: 1, startsAt: 1 });
export default mongoose.model<IMeeting>("Meeting", schema);
