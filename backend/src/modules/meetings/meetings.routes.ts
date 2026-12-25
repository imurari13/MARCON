import crypto from "node:crypto";
import { Router } from "express";
import type { QueryFilter } from "mongoose";
import { z } from "zod";
import { env } from "../../config/env.js";
import Announcement from "../../models/Announcement.js";
import Holiday from "../../models/Holiday.js";
import LeaveRequest from "../../models/LeaveRequest.js";
import Meeting, { type IMeeting } from "../../models/Meeting.js";
import User from "../../models/User.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { audit } from "../../utils/audit.js";
import { isObjectId, todayISO } from "../../utils/date.js";
import { meetingNotice, meetingRecipients } from "../../utils/meeting-notices.js";
import { notifyMany } from "../../utils/notify.js";
import { liveCount } from "../../utils/signaling.js";

export const meetingsRouter = Router();
meetingsRouter.use(requireAuth);

const actor = (res: { locals: Record<string, unknown> }) => res.locals.user as { id: string; role: string; fullName: string };
const canJoin = (m: Pick<IMeeting, "audience" | "hostId" | "invitees">, userId: string) => m.audience === "ALL" || String(m.hostId) === userId || m.invitees.some((i) => String(i) === userId);
const endsAt = (m: Pick<IMeeting, "startsAt" | "durationMinutes">) => new Date(m.startsAt.getTime() + m.durationMinutes * 60_000);

type Lean = IMeeting & { _id: unknown };
const shape = async (list: Lean[], userId: string) => {
  const hosts = new Map((await User.find({ _id: { $in: list.map((m) => m.hostId) } }).select("name").lean()).map((u) => [String(u._id), u.name]));
  const now = Date.now();
  return list.map((m) => {
    const inRoom = liveCount(m.roomId);
    return {
      id: String(m._id), title: m.title, description: m.description ?? "", host: hosts.get(String(m.hostId)) ?? "Someone", hostId: String(m.hostId), isHost: String(m.hostId) === userId,
      startsAt: m.startsAt, durationMinutes: m.durationMinutes, audience: m.audience, status: m.status, invitees: m.invitees.length,
      inRoom, live: m.status === "SCHEDULED" && inRoom > 0,
      startsInSeconds: Math.round((m.startsAt.getTime() - now) / 1000), over: endsAt(m).getTime() < now && inRoom === 0,
    };
  });
};

/** People that can be invited (names only — no contact details). */
meetingsRouter.get("/people", async (_req, res, next) => {
  try { res.json({ people: (await User.find({ isActive: true }).select("name designation department").sort({ name: 1 }).lean()).map((u) => ({ id: String(u._id), name: u.name, designation: u.designation ?? u.department ?? "" })) }); } catch (e) { next(e); }
});

meetingsRouter.get("/ice", (_req, res) => {
  let iceServers: unknown = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  try { if (env.ICE_SERVERS) iceServers = JSON.parse(env.ICE_SERVERS); } catch { console.error("ICE_SERVERS is not valid JSON"); }
  res.json({ iceServers });
});

meetingsRouter.get("/", async (_req, res, next) => {
  try {
    const me = actor(res);
    const since = new Date(Date.now() - 6 * 3600_000);
    const found = await Meeting.find({ status: "SCHEDULED", startsAt: { $gte: new Date(Date.now() - 30 * 24 * 3600_000) }, $or: [{ audience: "ALL" }, { hostId: me.id }, { invitees: me.id }] }).sort({ startsAt: 1 }).limit(100).lean<Lean[]>();
    const all = await shape(found, me.id);
    res.json({ meetings: all.filter((m) => !m.over || new Date(m.startsAt) >= since) });
  } catch (e) { next(e); }
});

/** Everything that is happening right now: live rooms, what starts soon, fresh announcements and today's calendar. */
meetingsRouter.get("/now", async (_req, res, next) => {
  try {
    const me = actor(res);
    const now = Date.now(), date = todayISO();
    const visible: QueryFilter<IMeeting> = { status: "SCHEDULED", $or: [{ audience: "ALL" }, { hostId: me.id }, { invitees: me.id }] };
    const [candidates, announcements, holiday, onLeave] = await Promise.all([
      Meeting.find({ ...visible, startsAt: { $gte: new Date(now - 6 * 3600_000), $lte: new Date(now + 24 * 3600_000) } }).sort({ startsAt: 1 }).limit(30).lean<Lean[]>(),
      Announcement.find(me.role === "EMPLOYEE" ? { audience: "ALL" } : {}).sort({ publishedAt: -1 }).limit(3).lean(),
      Holiday.findOne({ date }).select("name").lean(),
      LeaveRequest.countDocuments({ status: "APPROVED", startDate: { $lte: date }, endDate: { $gte: date } }),
    ]);
    const shaped = await shape(candidates, me.id);
    res.json({
      live: shaped.filter((m) => m.live),
      soon: shaped.filter((m) => !m.live && !m.over && m.startsInSeconds > -15 * 60).slice(0, 5),
      announcements: announcements.map((a) => ({ id: String(a._id), title: a.title, body: a.body.slice(0, 200), publishedAt: a.publishedAt, acknowledged: a.acknowledgedBy.some((u) => String(u) === me.id) })),
      today: { date, holiday: holiday?.name ?? null, onLeave },
    });
  } catch (e) { next(e); }
});

const createSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  startsAt: z.string().datetime().optional(), // omitted = start right now
  durationMinutes: z.number().int().min(5).max(600).default(30),
  audience: z.enum(["ALL", "INVITED"]).default("INVITED"),
  invitees: z.array(z.string()).max(200).default([]),
});

meetingsRouter.post("/", async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Enter valid meeting details" }); return; }
    const me = actor(res), d = parsed.data;
    if (d.audience === "ALL" && me.role === "EMPLOYEE") { res.status(403).json({ error: "Only managers, HR and the CEO can invite everyone" }); return; }
    const startsAt = d.startsAt ? new Date(d.startsAt) : new Date();
    if (d.startsAt && startsAt.getTime() < Date.now() - 5 * 60_000) { res.status(400).json({ error: "Pick a start time that hasn’t passed" }); return; }
    const invitees = [...new Set(d.invitees.filter(isObjectId))].filter((id) => id !== me.id);
    if (d.audience === "INVITED" && !invitees.length) { res.status(400).json({ error: "Invite at least one person" }); return; }
    if (invitees.length && await User.countDocuments({ _id: { $in: invitees }, isActive: true }) !== invitees.length) { res.status(400).json({ error: "One of the invited people was not found" }); return; }

    const meeting = await Meeting.create({ ...d, startsAt, invitees, hostId: me.id, roomId: crypto.randomBytes(12).toString("hex") });
    void audit(req, "MEETING_CREATED", "Meeting", meeting.id, { audience: d.audience });
    // Invitations go out in the background (in-app + email + WhatsApp); instant meetings announce "live" straight away.
    const instant = startsAt.getTime() <= Date.now() + 2 * 60_000;
    void meetingRecipients(meeting).then((people) => notifyMany(people, () => meetingNotice(instant ? "LIVE" : "INVITE", meeting, me.fullName))).catch((e) => console.error("Meeting invitations failed", e));
    res.status(201).json({ meeting: (await shape([meeting.toObject() as Lean], me.id))[0] });
  } catch (e) { next(e); }
});

meetingsRouter.get("/:id", async (req, res, next) => {
  try {
    const id = req.params.id, me = actor(res);
    if (!id || !isObjectId(id)) { res.status(400).json({ error: "Invalid meeting" }); return; }
    const meeting = await Meeting.findById(id).lean<Lean>();
    if (!meeting || !canJoin(meeting, me.id)) { res.status(404).json({ error: "Meeting not found" }); return; }
    res.json({ meeting: (await shape([meeting], me.id))[0] });
  } catch (e) { next(e); }
});

meetingsRouter.post("/:id/cancel", async (req, res, next) => {
  try {
    const id = req.params.id, me = actor(res);
    if (!id || !isObjectId(id)) { res.status(400).json({ error: "Invalid meeting" }); return; }
    const meeting = await Meeting.findOneAndUpdate({ _id: id, status: "SCHEDULED", ...(["CEO", "HR"].includes(me.role) ? {} : { hostId: me.id }) }, { $set: { status: "CANCELLED" } }, { returnDocument: "after" });
    if (!meeting) { res.status(404).json({ error: "Meeting not found, or you are not the host" }); return; }
    void audit(req, "MEETING_CANCELLED", "Meeting", meeting.id);
    void meetingRecipients(meeting).then((people) => notifyMany(people, () => meetingNotice("CANCELLED", meeting, me.fullName))).catch((e) => console.error("Cancellation notices failed", e));
    res.status(204).end();
  } catch (e) { next(e); }
});
