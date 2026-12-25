import type { Types } from "mongoose";
type Id = Types.ObjectId;
import { env } from "../config/env.js";
import Attendance from "../models/Attendance.js";
import AttendanceRegularization from "../models/AttendanceRegularization.js";
import Holiday from "../models/Holiday.js";
import LeaveRequest from "../models/LeaveRequest.js";
import Notification from "../models/Notification.js";
import Meeting from "../models/Meeting.js";
import { meetingNotice, meetingRecipients } from "./meeting-notices.js";
import Organization from "../models/Organization.js";
import User from "../models/User.js";
import { tenants } from "../tenancy/context.js";
import { addDays, isCompanyWeeklyHoliday, timeOf, todayISO } from "./date.js";
import { emailConfigured } from "./mailer.js";
import { whatsappConfigured } from "./whatsapp.js";
import { RECIPIENT_FIELDS, notifyUser, type Notice, type Recipient } from "./notify.js";
import { dueReminder, effectiveHours, hhmm, managerAlertDue, toMinutes, type ReminderKind } from "./reminder-plan.js";

interface Person extends Recipient { workStartTime: string; workEndTime: string; managerId?: Id | null }
type Message = Notice;
const deliver = notifyUser;

function messageFor(kind: ReminderKind, date: string, start: string, end: string): Message {
  const link = "/attendance";
  const lateAt = hhmm(toMinutes(start) + env.LATE_GRACE_MINUTES);
  switch (kind) {
    case "PRE_SHIFT": return { key: `PRE_SHIFT:${date}`, type: "REMINDER", title: `Your shift starts at ${start}`, body: `Remember to check in. After ${lateAt} you will need to give a reason.`, link, subject: `Reminder: your shift starts at ${start}`, tone: "info", cta: "Check in" };
    case "SHIFT_STARTED": return { key: `SHIFT_STARTED:${date}`, type: "REMINDER", title: "Your shift has started — check in", body: `Check in by ${lateAt}. After that you will need to give a reason.`, link, subject: "Your shift has started — please check in", tone: "warn", cta: "Check in now" };
    case "RUNNING_LATE": return { key: `RUNNING_LATE:${date}`, type: "REMINDER", title: "You haven’t checked in yet", body: `Your shift started at ${start}. You can still check in by giving a reason, and it will be marked as a late login. Or request leave or work from home if you are not coming in.`, link, subject: "You haven’t checked in yet", tone: "bad", cta: "Check in now" };
    case "CHECKOUT_DUE": return { key: `CHECKOUT_DUE:${date}`, type: "REMINDER", title: "Shift complete — don’t forget to check out", body: `Your shift ends at ${end}. Once your assigned hours are done, check out so today’s attendance is complete.`, link, subject: "Don’t forget to check out", tone: "ok", cta: "Check out" };
  }
}

export interface RunSummary { organizations: number; created: number; emailed: number; whatsapped: number }

/** "Starting soon" (10 min before) and "live now" (at start) for every scheduled meeting, to everyone invited. */
async function runMeetingReminders(now: Date, summary: RunSummary): Promise<void> {
  const meetings = await Meeting.find({ status: "SCHEDULED", startsAt: { $gte: new Date(now.getTime() - 5 * 60_000), $lte: new Date(now.getTime() + 10 * 60_000) } }).lean();
  for (const meeting of meetings) {
    const minutes = Math.ceil((meeting.startsAt.getTime() - now.getTime()) / 60_000);
    const stage = minutes > 0 ? "SOON" : "LIVE";
    const [people, host] = await Promise.all([meetingRecipients(meeting), User.findById(meeting.hostId).select("name").lean()]);
    for (const person of people) { const r = await notifyUser(person, meetingNotice(stage, meeting, host?.name ?? "The host", minutes)); if (r.created) summary.created++; if (r.emailed) summary.emailed++; if (r.whatsapped) summary.whatsapped++; }
    if (stage === "SOON" && host) { const hostFull = await User.findById(meeting.hostId).select(RECIPIENT_FIELDS).lean<Recipient>(); if (hostFull) await notifyUser(hostFull, { ...meetingNotice("SOON", meeting, "You", minutes), key: `MEETING_SOON:${meeting._id}`, body: `Your meeting “${meeting.title}” begins in ${minutes} min.` }); }
  }
}

async function runForOrganization(now: Date, summary: RunSummary): Promise<void> {
  await runMeetingReminders(now, summary);
  const date = todayISO();
  if (isCompanyWeeklyHoliday(date) || await Holiday.exists({ date })) return;
  const nowMinutes = toMinutes(timeOf(now));

  const [people, records, leaves] = await Promise.all([
    User.find({ isActive: true }).select(`${RECIPIENT_FIELDS} workStartTime workEndTime managerId`).lean<Person[]>(),
    Attendance.find({ date }).select("userId checkOut").lean<{ userId: Id; checkOut?: Date | null }[]>(),
    LeaveRequest.find({ status: "APPROVED", halfDay: false, startDate: { $lte: date }, endDate: { $gte: date } }).distinct("userId"),
  ]);
  const punch = new Map(records.map((r) => [String(r.userId), r]));
  const onLeave = new Set(leaves.map(String));
  const byId = new Map(people.map((p) => [String(p._id), p]));
  const count = (r: { created: boolean; emailed: boolean; whatsapped: boolean }) => { if (r.created) summary.created++; if (r.emailed) summary.emailed++; if (r.whatsapped) summary.whatsapped++; };

  for (const person of people) {
    const id = String(person._id);
    if (onLeave.has(id)) continue;
    const record = punch.get(id);
    const plan = { date, nowMinutes, start: person.workStartTime, end: person.workEndTime, checkedIn: !!record, checkedOut: !!record?.checkOut, lead: env.REMINDER_LEAD_MINUTES, grace: env.LATE_GRACE_MINUTES };
    const hours = effectiveHours(date, person.workStartTime, person.workEndTime);
    if (!hours) continue;
    const startLabel = hhmm(hours.start), endLabel = hhmm(hours.end);

    const kind = dueReminder(plan);
    if (kind) count(await deliver(person, messageFor(kind, date, startLabel, endLabel)));

    if (!record && managerAlertDue(plan, env.MANAGER_ALERT_MINUTES) && person.managerId) {
      const manager = byId.get(String(person.managerId));
      if (manager && !onLeave.has(String(manager._id))) {
        count(await deliver(manager, { key: `TEAM_LATE:${date}:${id}`, type: "TEAM_ALERT", title: `${person.name} hasn’t checked in`, body: `${person.name}’s shift started at ${startLabel} and there is no check-in yet.`, link: "/attendance", subject: `${person.name} hasn’t checked in yet`, tone: "warn", cta: "Open attendance" }));
      }
    }
  }

  // Yesterday-or-earlier punches that were never closed block today's check-in, so say so before the shift starts.
  const open = await Attendance.find({ date: { $lt: date, $gte: addDays(date, -14) }, checkOut: null }).select("userId date").sort({ date: 1 }).lean<{ userId: Id; date: string }[]>();
  if (open.length) {
    const covered = new Set((await AttendanceRegularization.find({ status: { $in: ["PENDING", "APPROVED"] }, requestedCheckOut: { $ne: null }, date: { $in: open.map((o) => o.date) } }).select("userId date").lean<{ userId: Id; date: string }[]>()).map((r) => `${r.userId}|${r.date}`));
    const seen = new Set<string>();
    for (const item of open) {
      const id = String(item.userId);
      const person = byId.get(id);
      if (!person || seen.has(id) || covered.has(`${id}|${item.date}`) || onLeave.has(id)) continue;
      seen.add(id);
      const startsAt = effectiveHours(date, person.workStartTime, person.workEndTime)?.start;
      if (startsAt === undefined || nowMinutes < startsAt - env.REMINDER_LEAD_MINUTES || nowMinutes >= startsAt + 240) continue;
      if (await Notification.exists({ userId: person._id, type: "MISSED_CHECKOUT", link: `/attendance?date=${item.date}` })) continue; // sent by the previous version of this job
      count(await deliver(person, { key: `MISSED_CHECKOUT:${item.date}`, type: "MISSED_CHECKOUT", title: "Missed check-out", body: `You did not check out on ${item.date}. Send an attendance correction before you check in today.`, link: `/attendance?date=${item.date}`, subject: `Missed check-out on ${item.date}`, tone: "bad", cta: "Request correction" }));
    }
  }
}

/** One pass over every organization. Safe to run every minute and from several servers at once. */
export async function runAttendanceReminders(now = new Date()): Promise<RunSummary> {
  const summary: RunSummary = { organizations: 0, created: 0, emailed: 0, whatsapped: 0 };
  const organizations = [{ slug: "default" }, ...(await Organization.find({ isActive: true }).select("slug").lean<{ slug: string }[]>())];
  for (const organization of organizations) {
    summary.organizations++;
    try { await tenants.run({ organizationId: organization.slug }, () => runForOrganization(now, summary)); }
    catch (error) { console.error(`Attendance reminders failed for ${organization.slug}`, error); }
  }
  return summary;
}

let timer: NodeJS.Timeout | null = null;
let running = false;
const tick = async () => {
  if (running) return;
  running = true;
  try { const s = await runAttendanceReminders(); if (s.created || s.emailed || s.whatsapped) console.log(`Reminders: ${s.created} created, ${s.emailed} emailed, ${s.whatsapped} on WhatsApp`); }
  catch (error) { console.error("Reminder run failed", error); }
  finally { running = false; }
};

export function startReminderScheduler(): void {
  if (!env.REMINDERS_ENABLED || timer) return;
  console.log(`Attendance reminders on (${[emailConfigured() && "email", whatsappConfigured() && "WhatsApp", "in-app"].filter(Boolean).join(" + ")}${emailConfigured() ? "" : " — set SMTP_* or RESEND_API_KEY to send email"}).`);
  setTimeout(() => { void tick(); }, 5_000).unref();
  timer = setInterval(() => { void tick(); }, 60_000);
  timer.unref();
}

export function stopReminderScheduler(): void { if (timer) clearInterval(timer); timer = null; }
export const runReminderTick = tick;
