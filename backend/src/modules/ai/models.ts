import mongoose, { Schema } from "mongoose";

const sourceSchema = new Schema({ type: { type: String, required: true }, id: String, title: String, timestamp: Date }, { _id: false });

export const AIConversation = mongoose.model("AIConversation", new Schema({
  organizationId: { type: String, required: true, index: true }, userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, maxlength: 120, default: "New conversation" },
}, { timestamps: true }));
AIConversation.schema.index({ organizationId: 1, userId: 1, updatedAt: -1 });

export const AIMessage = mongoose.model("AIMessage", new Schema({
  organizationId: { type: String, required: true, index: true }, conversationId: { type: Schema.Types.ObjectId, ref: "AIConversation", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true, maxlength: 16000 }, sources: { type: [sourceSchema], default: [] },
}, { timestamps: true }));
AIMessage.schema.index({ organizationId: 1, conversationId: 1, createdAt: 1 });

export const KnowledgeDocument = mongoose.model("KnowledgeDocument", new Schema({
  organizationId: { type: String, required: true, index: true }, title: { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 }, category: { type: String, required: true, maxlength: 80 }, content: { type: String, required: true, maxlength: 200000, select: false },
  uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true }, visibility: { type: String, enum: ["ALL", "MANAGEMENT"], default: "ALL" },
  version: { type: Number, default: 1 }, processingStatus: { type: String, enum: ["READY", "PENDING", "FAILED"], default: "READY" },
}, { timestamps: true }));
KnowledgeDocument.schema.index({ organizationId: 1, visibility: 1, updatedAt: -1 });

export const AIUsageLog = mongoose.model("AIUsageLog", new Schema({
  organizationId: { type: String, required: true, index: true }, userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, provider: String, model: String,
  requestType: String, latency: Number, status: String,
}, { timestamps: true }));
AIUsageLog.schema.index({ organizationId: 1, userId: 1, createdAt: -1 });

export const AIFeedback = mongoose.model("AIFeedback", new Schema({
  organizationId: { type: String, required: true, index: true }, userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, conversationId: { type: Schema.Types.ObjectId, required: true },
  messageId: { type: Schema.Types.ObjectId, required: true }, rating: { type: Number, min: 1, max: 5, required: true }, feedback: { type: String, maxlength: 1000 },
}, { timestamps: true }));
