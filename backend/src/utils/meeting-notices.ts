import type { Types } from "mongoose";
import { env } from "../config/env.js";
import type { IMeeting } from "../models/Meeting.js";
import User from "../models/User.js";
import { RECIPIENT_FIELDS, type Notice, type Recipient } from "./notify.js";

export const whenLabel = (d: Date): string => new Intl.DateTimeFormat("en-IN", { timeZone: env.APP_TIMEZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d);

/** Everyone who should hear about a meeting (never the host). */
export async function meetingRecipients(meeting: Pick<IMeeting, "audience" | "invitees" | "hostId">): Promise<Recipient[]> {
  const filter = meeting.audience === "ALL" ? { isActive: true } : { isActive: true, _id: { $in: meeting.invitees } };
  const people = await User.find({ ...filter, _id: { ...(meeting.audience === "ALL" ? {} : { $in: meeting.invitees }), $ne: meeting.hostId as Types.ObjectId } }).select(RECIPIENT_FIELDS).lean<Recipient[]>();
  return people;
}

export type MeetingStage = "INVITE" | "CANCELLED" | "SOON" | "LIVE";
export function meetingNotice(stage: MeetingStage, m: { _id: unknown; title: string; startsAt: Date }, host: string, minutes = 0): Notice {
  const link = `/meetings/${String(m._id)}`;
  const id = String(m._id);
  switch (stage) {
    case "INVITE": return { key: `MEETING_INVITE:${id}`, type: "MEETING", title: `Meeting: ${m.title}`, body: `${host} invited you — ${whenLabel(m.startsAt)}. Join from MarcOn with one tap.`, link, subject: `Invitation: ${m.title} (${whenLabel(m.startsAt)})`, tone: "info", cta: "View meeting" };
    case "CANCELLED": return { key: `MEETING_CANCELLED:${id}`, type: "MEETING", title: `Cancelled: ${m.title}`, body: `${host} cancelled the meeting that was planned for ${whenLabel(m.startsAt)}.`, link: "/meetings", subject: `Cancelled: ${m.title}`, tone: "bad", cta: "Open meetings" };
    case "SOON": return { key: `MEETING_SOON:${id}`, type: "MEETING", title: `Starting in ${minutes} min: ${m.title}`, body: `${host}’s meeting begins at ${whenLabel(m.startsAt)}. Check your camera and microphone, then join.`, link, subject: `Starting soon: ${m.title}`, tone: "warn", cta: "Join meeting" };
    case "LIVE": return { key: `MEETING_LIVE:${id}`, type: "MEETING", title: `Live now: ${m.title}`, body: `${host} is waiting for you in the meeting room.`, link, subject: `Live now: ${m.title}`, tone: "bad", cta: "Join now" };
  }
}
